# PF02 · action-space compatibility audit

Base PR252 `1be918304b00391bd4ea80c41f6f599e85723f5d`. `tools/qa/audit-pf253-packets.ts` inventories5,669 named definitions across retained Rules2/3/4, ordinary/core/late budget variants, A/B15/25 with all three penalties, and Daily400. Repeated named M1/budget versions are separate definitions, not independent geometries. It replays every existing certificate; Rules4 steps are compared with the independent gameplay oracle.

Initial result:5,495 `FULL_PACKET_CERTIFIED`,54 `NEEDS_ALTERNATIVE_PROOF`,120 `NO_CERTIFICATE` (the existing unissued late-campaign template descriptors). Zero baseline replay errors.54 certificates actually use proper partial roots; replacing those commands with full packets does not itself yield a winning route. These counts do **not** prove54 unsolvable initial boards. A separate bounded full-packet search is in progress, retaining every proposal/UNKNOWN and exact state in `.recording/pf253/packet-{baseline,alternatives}.json`.

The affected current A/B identities include L82 seed844605 and L98 seed1004602, in both reserve controls and all budget versions. Archived L17/L20 and late/Daily definitions are also affected. Do not erase those immutable IDs or silently replace a restored attempt with a new seed.

## Concrete ordered-state conflict

`campaign-ha4-17-17002-521dd7d50128183f-334ebabc`, before certificate action21 (zero-based), has the accessible ordered packet `[workdays_5,workdays_4,workdays_3,workdays_2,workdays_1]` and its leader already in foundation1. Original command root7 moves only `workdays_1`; the next commands peel2→3→4→5. The exact board is preserved in the machine report.

This is a direct consequence of the existing source-shaped contracts: `playAllows` builds descending ordered stacks (`targetOrder === sourceOrder+1`); `homeAllows` admits the next ascending source root (`sourceOrder === targetOrder+1`). `groupExtends` treats the descending same-category stack as one accessible packet. Thus moving the entire5→1 packet cannot use the old1→5 foundation command. Normative archived partial roots remain intact in code and evidence.

A new initial full-packet witness can avoid creating some such stacks, but that alone is insufficient proof for already-restored intermediate states. Any exception for ordered input, batch-foundation rule, state migration or new version must be explicit. No such exception/migration has been activated. The issue explicitly requires agreement if changing input alone is insufficient.

## Owner decision29Nov

The owner explicitly selected the ordered exception in chat: **ordered selects the next exposed top card; all other accessible packets move whole**. This retains normative archived Rules4 roots, budgets and saves, without batch-foundation rule changes or migration. The player policy now projects this exception independently of the pressed card, checks the same action space in input/Hint/Continue and audits all certificates again. Boundaries remain normative; an attached bound card cannot be peeled until its original cut/unbind rule permits it.

The strict no-exceptions full-packet probe found11 finite alternatives and43 bounded UNKNOWN across the54 affected named versions, at10,000 states/20s per distinct board/budget; UNKNOWN is not unsolvability. Those proposals are retained as research controls, not activated as new budgets or rules. A separate `packet-owner-policy.json` records actual owner-policy replay/repair and any remaining exact counterexamples.
