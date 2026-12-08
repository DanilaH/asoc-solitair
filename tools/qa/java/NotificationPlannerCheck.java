package com.danilah.asocsolitair;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.TimeZone;
import static com.danilah.asocsolitair.NotificationPlanner.*;

final class NotificationPlannerCheck {
    private static final TimeZone UTC = TimeZone.getTimeZone("UTC");
    private static final long START = Instant.parse("2026-12-07T09:00:00Z").toEpochMilli();
    private static final Set<String> CHANNELS = Set.of("daily", "events", "return");
    private static long at(int hour) { return START + (hour - 9) * HOUR; }
    private static Candidate candidate(String key, int priority, long start, long end, boolean major, boolean comeback) {
        return new Candidate(key, key, key, "daily", priority, start, end, null, major, false, comeback);
    }
    private static void check(boolean expected, String label) {
        if (!expected) throw new AssertionError(label);
    }
    public static void main(String[] args) {
        Candidate earned = candidate("claim", 90, at(9), at(21), true, false);
        Candidate normal = candidate("resume", 40, at(9), at(21), false, false);
        Candidate daily = candidate("today", 110, at(9), at(21), false, false);
        check(next(List.of(earned, daily), List.of(), CHANNELS, at(9), at(9), at(9), 38, UTC)
            .candidate().equals(daily), "explicit Daily outranks earned at same slot");
        check(next(List.of(earned, daily), List.of(), CHANNELS, at(9), at(9), at(9), 38, UTC)
            .due() == at(15), "two distinct eligible reasons can split a day");
        check(next(List.of(daily, earned), List.of(), Set.of(), at(9), at(9), at(9), 38, UTC) == null,
            "permission and channel block");
        check(!permits(earned, List.of(), at(21), at(9), UTC), "end of window");
        check(!permits(earned, List.of(), at(8), at(8), UTC), "quiet time");
        var posts = List.of(new Dispatch("one", at(9), true, true), new Dispatch("two", at(13), true, true));
        check(!permits(earned, posts, at(16), at(9), UTC), "global interval");
        check(permits(earned, posts, at(17), at(9), UTC), "earned third slot");
        check(!permits(normal, posts, at(17), at(9), UTC), "ordinary reason cannot occupy third slot");
        check(!permits(earned, List.of(new Dispatch("claim", at(9), true, true)), at(17), at(9), UTC), "dedup");
        check(permits(earned, List.of(new Dispatch("claim", at(17), false, false)), at(17), at(9), UTC),
            "failed attempts do not consume a reason or block a delivery slot");
        check(giftClockAgrees(7 * DAY, 9, 1000, 9, 1000 + 7 * DAY), "same-boot gift forecast");
        check(!giftClockAgrees(14 * DAY, 9, 1000, 10, 1000 + 14 * DAY), "reboot requires generic copy");
        check(!giftClockAgrees(30 * DAY, 9, 1000, 9, 1000 + 7 * DAY), "wall shift requires generic copy");
        check(!permits(daily, List.of(new Dispatch("future", at(19), false, true)), at(18), at(9), UTC), "backwards clock");
        check(!permits(earned, List.of(new Dispatch("x", at(17) - DAY + HOUR, true, true),
            new Dispatch("y", at(9), true, true), new Dispatch("z", at(13), true, true)), at(17), at(9), UTC), "rolling cap");
        var bins = List.of(new ActivityBin("2026-12-07", 25), new ActivityBin("2026-12-06", 25),
            new ActivityBin("2026-12-05", 25), new ActivityBin("2026-12-04", 25), new ActivityBin("2026-12-03", 39));
        check(preferredBin(bins, "2026-12-07", UTC, 38) == 25, "five-day learning");
        check(preferredBin(bins.subList(0, 4), "2026-12-07", UTC, 38) == 38, "four days use fallback");
        TimeZone ny = TimeZone.getTimeZone("America/New_York");
        check(slotTime("2026-03-08", 38, ny) - slotTime("2026-03-07", 38, ny) == 23 * HOUR, "DST wall time");
        var missed = candidate("missed", 20, at(9) - DAY, at(9), false, true);
        check(next(List.of(missed), List.of(), CHANNELS, at(9), at(9), at(9), 38, UTC) == null, "no catch-up");
        List<Dispatch> history = new ArrayList<>();
        List<Candidate> inactivity = new ArrayList<>();
        for (int day : new int[] {1, 3, 7, 14, 30})
            inactivity.add(candidate("D" + day, 20, START + day * DAY, START + (day + 1) * DAY, false, true));
        long clock = START - 1;
        for (int day = 0; day < 35; day++) {
            long limit = START + (day + 1) * DAY;
            Plan plan;
            while ((plan = next(inactivity, history, CHANNELS, clock, START, START, 38, UTC)) != null && plan.due() < limit) {
                clock = plan.due();
                history.add(new Dispatch(plan.candidate().dedup(), clock, false, true));
                System.out.println(plan.candidate().key() + " " + Instant.ofEpochMilli(clock));
            }
            clock = Math.max(clock, limit - 1);
        }
        check(history.size() == 5, "one comeback per reached stage across 35 days");
        List<Dispatch> regular = new ArrayList<>();
        int maximum = 0, quiet = 0;
        for (int day = 0; day < 35; day++) {
            long open = START + day * DAY, end = open + 12 * HOUR;
            List<Candidate> reasons = new ArrayList<>();
            if (day % 5 != 4) {
                reasons.add(candidate("daily:" + day, 110, open, end, false, false));
                reasons.add(candidate("tasks.chest:" + day, 90, open, end, true, false));
            }
            if (day % 5 == 0) reasons.add(candidate("treasure.expiry:" + day, 100, open, end, true, false));
            long time = open;
            int delivered = 0;
            Plan plan;
            while ((plan = next(reasons, regular, CHANNELS, time, open, open, 38, UTC)) != null && plan.due() < end) {
                int slot = delivered + 1;
                check(slot <= 3, "multi-provider daily cap");
                check(slot < 3 || plan.candidate().major(), "third is major");
                time = plan.due();
                regular.add(new Dispatch(plan.candidate().dedup(), time, true, true));
                delivered++;
            }
            maximum = Math.max(maximum, delivered);
            if (delivered == 0) quiet++;
        }
        check(maximum == 3 && quiet == 7, "regular play during 35 days permits valuable third slots and silent days");
        System.out.println("regular days=35 posted=" + regular.size() + " quiet=" + quiet + " max=" + maximum);
        System.out.println("PASS native planner policy and civil-time boundaries");
    }
}
