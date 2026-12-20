# Evidence protocol

_Changes to this protocol require founder approval._

## Stars measure evidence strength only

| Stars | Rule (accepted sources only)                                                                                   |
| ----- | -------------------------------------------------------------------------------------------------------------- |
| 0     | No accepted source                                                                                             |
| 1     | One independent source                                                                                         |
| 2     | Two independent sources                                                                                        |
| 3     | Three or more independent sources, **or** an accepted authoritative finding (court judgment, official inquiry) |

Stars are never based on deaths, popularity, article counts, votes or notoriety, and are not verdicts or probabilities.

## Independence

Sources linked as `republishes` or `same_original` count once, including chains (A ← B ← C). `cites` does not merge sources. Pending and rejected sources never count.

## Two separate assessments

- **Incident evidence:** accepted sources marked "supports the incident facts".
- **Attribution evidence:** the sources linked to that specific claim.

## Thresholds

- Publishing an incident: ≥1 star, by a senior editor.
- Establishing responsibility: ≥2 stars on that claim, by a senior editor; an admin if the actor is a living individual.

## Casualty figures

Each figure cites one accepted source and explains its uncertainty. Confirmed figures are a single number and exclude missing people. Figures are displayed side by side, never summed or averaged.

## File integrity

Hashes (Milestone 6) detect changes to stored files. They do not prove a claim is true.
