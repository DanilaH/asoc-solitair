package com.danilah.asocsolitair;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.Locale;
import java.util.TimeZone;
import java.util.Comparator;
import java.util.List;
import java.util.Set;

/** App-independent arbitration. The Android adapter owns permission, persistence and delivery. */
final class NotificationPlanner {
    static final long HOUR = 3_600_000;
    static final long DAY = 24 * HOUR;
    static final long SLOT = HOUR / 2;
    static final long LATE = 2 * HOUR;
    private static final long HORIZON = 31 * DAY;

    record Candidate(String key, String dedup, String reason, String channel, int priority, long available, long expires,
                     String civilDay, boolean major, boolean repeat, boolean comeback) {
        Candidate withPriority(int value) {
            return new Candidate(key, dedup, reason, channel, value, available, expires, civilDay, major, repeat, comeback);
        }
    }
    record Dispatch(String key, long at, boolean consumed, boolean mayHavePosted) {}
    record ActivityBin(String date, int bin) {}
    record Plan(Candidate candidate, long due) {}

    private static final Comparator<Candidate> PRIORITY = Comparator
        .comparingInt(Candidate::priority).reversed()
        .thenComparingLong(Candidate::expires)
        .thenComparingLong(Candidate::available)
        .thenComparing(Candidate::key);
    private static final Comparator<Plan> ORDER = Comparator.comparingLong(Plan::due)
        .thenComparing(Plan::candidate, PRIORITY);

    private NotificationPlanner() {}

    static boolean giftClockAgrees(long sincePlay, long playBoot, long playElapsed, long boot, long elapsed) {
        return sincePlay >= 7 * DAY && playBoot >= 0 && boot == playBoot && playElapsed >= 0 &&
            elapsed >= playElapsed && Math.abs(sincePlay - (elapsed - playElapsed)) <= 300_000;
    }

    static int preferredBin(List<ActivityBin> entries, String today, TimeZone zone, int previous) {
        int[] count = new int[48];
        int days = 0;
        for (ActivityBin entry : entries) {
            if (entry.date().compareTo(addDays(today, -13, zone)) < 0 || entry.date().compareTo(today) > 0) continue;
            days++;
            if (entry.bin() >= 18 && entry.bin() < 42) count[entry.bin()]++;
        }
        if (days < 5) return 38;
        int chosen = 38;
        for (int bin = 18; bin < 42; bin++)
            if (count[bin] > count[chosen] ||
                count[bin] == count[chosen] && Math.abs(bin - previous) < Math.abs(chosen - previous)) chosen = bin;
        return count[chosen] == 0 ? 38 : chosen;
    }

    static Plan next(List<Candidate> candidates, List<Dispatch> journal, Set<String> channels, long now,
                     long observed, long lastPlay, int preferred, TimeZone zone) {
        List<Plan> proposals = new ArrayList<>();
        java.util.Map<String, Integer> anchors = new java.util.HashMap<>();
        for (Candidate candidate : candidates) {
            if (!channels.contains(candidate.channel())) continue;
            long lead = candidate.priority() >= 100 ? 0 : 2 * HOUR;
            long start = Math.max(Math.max(now + 1, observed + lead), candidate.available());
            if (candidate.reason().equals("treasure.expiry") && start > candidate.available() + LATE)
                start = Math.max(start, candidate.expires() - 12 * HOUR);
            long end = Math.min(candidate.expires(), now + HORIZON);
            if (start >= end) continue;
            String first = date(start, zone), last = date(end - 1, zone);
            for (String day = first; day.compareTo(last) <= 0; day = addDays(day, 1, zone)) {
                int anchor = candidate.comeback() ? preferred :
                    anchors.computeIfAbsent(day, date -> pressureAnchor(candidates, journal, channels, observed, lastPlay, preferred, zone, date));
                long due = slot(candidate, journal, start, end, lastPlay, anchor, zone, day);
                if (due > 0) {
                    proposals.add(new Plan(candidate, due));
                    break;
                }
            }
        }
        proposals.sort(ORDER);
        if (proposals.isEmpty()) return null;
        Plan first = proposals.get(0);
        for (Plan comeback : proposals) {
            if (!comeback.candidate().comeback() || comeback.candidate().available() >= first.due() + DAY) continue;
            Plan adjusted = shareWindow(comeback, proposals, journal, now, observed, lastPlay, preferred, zone);
            if (adjusted != null) return adjusted;
        }
        return first;
    }

    private static Plan shareWindow(Plan comeback, List<Plan> proposals, List<Dispatch> journal,
                                    long now, long observed, long lastPlay, int preferred, TimeZone zone) {
        Candidate reason = comeback.candidate();
        List<Plan> competing = new ArrayList<>();
        for (Plan plan : proposals) {
            if ((plan.candidate().priority() == 110 || plan == proposals.get(0)) &&
                plan != comeback && plan.due() > reason.available() - DAY && plan.due() < reason.expires() + DAY)
                competing.add(plan);
        }
        if (competing.stream().noneMatch(plan -> plan.candidate().priority() == 110)) return null;
        List<Plan> proposed = new ArrayList<>(competing);
        proposed.add(comeback);
        if (compatible(proposed, journal, lastPlay, zone)) return null;

        List<Plan> returnSlots = choices(comeback, journal, now, observed, lastPlay, preferred, zone, reason.expires());
        // First preserve existing regular slots. Only move a regular slot
        // when that is necessary to preserve both reasons.
        for (Plan slot : returnSlots) {
            proposed.set(proposed.size() - 1, slot);
            if (compatible(proposed, journal, lastPlay, zone)) return earliest(proposed, competing, comeback, proposals);
        }
        List<List<Plan>> alternatives = new ArrayList<>();
        for (Plan plan : competing)
            alternatives.add(choices(plan, journal, now, observed, lastPlay, preferred, zone, reason.expires() + DAY));
        for (Plan slot : returnSlots) {
            proposed.clear();
            proposed.add(slot);
            if (fit(alternatives, 0, proposed, journal, lastPlay, zone))
                return earliest(proposed, competing, comeback, proposals);
        }
        return null;
    }

    private static List<Plan> choices(Plan original, List<Dispatch> journal, long now, long observed,
                                      long lastPlay, int preferred, TimeZone zone, long latest) {
        List<Plan> slots = new ArrayList<>();
        slots.add(original);
        Candidate candidate = original.candidate();
        long start = Math.max(Math.max(now + 1, observed + (candidate.priority() >= 100 ? 0 : 2 * HOUR)),
            candidate.available());
        long end = Math.min(Math.min(candidate.expires(), now + HORIZON), latest);
        String last = date(end - 1, zone);
        for (String day = date(start, zone); day.compareTo(last) <= 0; day = addDays(day, 1, zone)) {
            if (candidate.civilDay() != null && !day.equals(candidate.civilDay())) continue;
            for (int bin = preferred; bin < 42; bin++) addSlot(slots, original, journal, start, end, lastPlay, zone, day, bin);
            for (int bin = preferred - 1; bin >= 18; bin--) addSlot(slots, original, journal, start, end, lastPlay, zone, day, bin);
        }
        return slots;
    }

    private static void addSlot(List<Plan> slots, Plan original, List<Dispatch> journal, long start, long end,
                                long lastPlay, TimeZone zone, String day, int bin) {
        long due = slotTime(day, bin, zone);
        if (due != original.due() && due >= start && due < end && permits(original.candidate(), journal, due, lastPlay, zone))
            slots.add(new Plan(original.candidate(), due));
    }

    private static boolean fit(List<List<Plan>> choices, int index, List<Plan> selected, List<Dispatch> journal,
                               long lastPlay, TimeZone zone) {
        if (index == choices.size()) return true;
        for (Plan plan : choices.get(index)) {
            selected.add(plan);
            if (compatible(selected, journal, lastPlay, zone) && fit(choices, index + 1, selected, journal, lastPlay, zone)) return true;
            selected.remove(selected.size() - 1);
        }
        return false;
    }

    private static boolean compatible(List<Plan> plans, List<Dispatch> journal, long lastPlay, TimeZone zone) {
        List<Plan> chronological = new ArrayList<>(plans);
        chronological.sort(ORDER);
        List<Dispatch> prefix = new ArrayList<>(journal);
        for (Plan plan : chronological) {
            if (!permits(plan.candidate(), prefix, plan.due(), lastPlay, zone)) return false;
            // A simulated delivery is used for spacing, caps and dedup only.
            // The real ignored streak is evaluated from the durable journal.
            prefix.add(new Dispatch(plan.candidate().dedup(), plan.due(), true, true));
        }
        return true;
    }

    private static Plan earliest(List<Plan> adjusted, List<Plan> competing, Plan comeback, List<Plan> proposals) {
        Plan best = adjusted.stream().min(ORDER).orElseThrow();
        for (Plan original : proposals)
            if (original != comeback && !competing.contains(original) && ORDER.compare(original, best) < 0) return original;
        return best;
    }

    private static int pressureAnchor(List<Candidate> candidates, List<Dispatch> journal, Set<String> channels,
                                      long observed, long lastPlay, int preferred, TimeZone zone, String day) {
        long at = slotTime(day, preferred, zone);
        List<Candidate> useful = new java.util.ArrayList<>();
        for (Candidate candidate : candidates)
            if (candidate.priority() >= 60 && !candidate.comeback() && channels.contains(candidate.channel()) &&
                at >= observed + (candidate.priority() >= 100 ? 0 : 2 * HOUR) &&
                permits(candidate, journal, at, lastPlay, zone)) useful.add(candidate);
        long used = journal.stream().filter(row -> row.mayHavePosted() && date(row.at(), zone).equals(day)).count();
        if (useful.size() >= 3 && used == 0 && useful.stream().anyMatch(Candidate::major))
            return Math.max(18, preferred - 16);
        if (useful.size() >= 2 && used < 2)
            return Math.max(18, preferred - 8);
        return preferred;
    }

    private static long slot(Candidate candidate, List<Dispatch> journal, long start, long end, long lastPlay,
                             int preferred, TimeZone zone, String day) {
        if (candidate.civilDay() != null && !candidate.civilDay().equals(day)) return -1;
        long usual = slotTime(day, preferred, zone);
        if (candidate.reason().equals("treasure.expiry")) {
            long deadlineSlot = start <= candidate.available() + LATE ? candidate.available() : candidate.expires() - 12 * HOUR;
            if (date(deadlineSlot, zone).equals(day) && deadlineSlot >= start && deadlineSlot < end &&
                permits(candidate, journal, deadlineSlot, lastPlay, zone)) return deadlineSlot;
        }
        if (usual >= start && usual < end && permits(candidate, journal, usual, lastPlay, zone)) return usual;
        // Prefer the first useful slot after the usual time. An earlier slot is
        // useful only when the reason would expire or collide at the usual time.
        for (int bin = preferred + 1; bin < 42; bin++) {
            long at = slotTime(day, bin, zone);
            if (at >= start && at < end && permits(candidate, journal, at, lastPlay, zone)) return at;
        }
        for (int bin = preferred - 1; bin >= 18; bin--) {
            long at = slotTime(day, bin, zone);
            if (at >= start && at < end && permits(candidate, journal, at, lastPlay, zone)) return at;
        }
        return -1;
    }

    static long slotTime(String day, int bin, TimeZone zone) {
        if (!day.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")) throw new IllegalArgumentException("Civil date");
        Calendar time = Calendar.getInstance(zone, Locale.ROOT);
        time.clear();
        time.set(Integer.parseInt(day.substring(0, 4)), Integer.parseInt(day.substring(5, 7)) - 1,
            Integer.parseInt(day.substring(8, 10)), bin / 2, (bin % 2) * 30, 0);
        return time.getTimeInMillis();
    }

    static String addDays(String day, int count, TimeZone zone) {
        Calendar date = Calendar.getInstance(zone, Locale.ROOT);
        date.setTimeInMillis(slotTime(day, 24, zone));
        date.add(Calendar.DATE, count);
        return date(date.getTimeInMillis(), zone);
    }

    static String date(long at, TimeZone zone) {
        Calendar date = Calendar.getInstance(zone, Locale.ROOT);
        date.setTimeInMillis(at);
        return String.format(Locale.ROOT, "%04d-%02d-%02d", date.get(Calendar.YEAR),
            date.get(Calendar.MONTH) + 1, date.get(Calendar.DAY_OF_MONTH));
    }

    static boolean permits(Candidate candidate, List<Dispatch> journal, long at, long lastPlay, TimeZone zone) {
        if (at < candidate.available() || at >= candidate.expires()) return false;
        if (!candidate.comeback() && candidate.priority() != 110 && lastPlay > 0 && at >= lastPlay + DAY) return false;
        Calendar local = Calendar.getInstance(zone, Locale.ROOT);
        local.setTimeInMillis(at);
        int hour = local.get(Calendar.HOUR_OF_DAY);
        String localDate = date(at, zone);
        if (hour < 9 || hour >= 21 ||
            candidate.civilDay() != null && !candidate.civilDay().equals(localDate)) return false;
        int rolling = 0, today = 0, ignored = 0;
        for (Dispatch entry : journal) {
            if (!entry.mayHavePosted()) continue;
            if (entry.at() > at) return false;
            long elapsed = at - entry.at();
            if (entry.key().equals(candidate.dedup()) && (!candidate.repeat() || elapsed < 7 * DAY)) return false;
            if (!entry.consumed() && entry.at() >= lastPlay) ignored++;
            if (elapsed < 4 * HOUR) return false;
            if (elapsed < DAY) rolling++;
            if (date(entry.at(), zone).equals(localDate)) today++;
        }
        return rolling < 3 && today < 3 && (Math.max(rolling, today) < 2 || candidate.major()) &&
            (ignored < 2 || candidate.priority() >= 60 || candidate.comeback());
    }
}
