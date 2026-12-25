# Milestone 1.0 — Complete Greybox Playthrough

## Overview

Milestone 1.0 connects all previous vertical slice systems (Milestones 0.1 through 0.9) into one seamless, start-to-finish 10-chapter playable mystery game. The player traverses Station Echo, restores power, intercepts and decodes an anomalous transmission, aligns the microwave receiver array, discovers that the signal originates from within the station itself, survives a close encounter with the entity manifested by the broadcast, and makes a final decision at the central command console.

---

## Chapter Breakdown & Flow

| #   | Chapter               | What the player does                                                                        | Ends when                                                   |
| :-- | :-------------------- | :------------------------------------------------------------------------------------------ | :---------------------------------------------------------- |
| 1   | Arrival               | Walk the approach road to the station                                                       | The security booth is reached                               |
| 2   | CompoundEntry         | Take the gate key from the booth, unlock the pedestrian gate, cross to the control building | The lobby is entered                                        |
| 3   | FacilityInvestigation | Search the control room                                                                     | The generator key is taken (or the generator hall is found) |
| 4   | PowerRestoration      | Start the generator east of the courtyard, then energize the control room circuit           | The control room has power                                  |
| 5   | SignalDiscovery       | Tune the receiver and decode the transmission                                               | The transmission is decoded                                 |
| 6   | SourceAnalysis        | Get to the roof, fix the east waveguide, align and sample three arrays, compare             | The local loop is revealed                                  |
| 7   | ThreatAftermath       | Return to the control room; hide, or run to the lobby when chased                           | The encounter is survived                                   |
| 8   | FinalDecision         | Use the command terminal                                                                    | A protocol is confirmed                                     |
| 9   | Ending                | Watch the ending sequence                                                                   | It finishes or is skipped                                   |
| 10  | PostCompletion        | Debriefing: restart or keep exploring                                                       | Restart                                                     |

### Getting to the roof

The antenna deck needs the **antenna access card**: supervisor key in the staff quarters storage
room → supervisor's office → card on the desk. From the control building lobby, the east stairs
lead to the upper corridor, and the stairs at its west end lead to the roof door.

---

## In-Game Player Guidance & Objectives

### Dynamic Objective HUD

- **HUD Location**: Top-left corner of the viewport.
- **Auto-Reveal**: Automatically fades in for 5 seconds when an objective is assigned, updated, or completed.
- **Recall Key**: Pressing `Q` toggles objective HUD visibility at any time.
- **Overlay Suppression**: Automatically suppressed during inspection overlays, reading documents, receiver mode, antenna tuning, and final decision terminals.

### Tiered Contextual Hint System

If a player spends time without completing an active step, the hint system gradually escalates guidance without breaking immersion:

1. **Tier 0 (None)**: Normal unassisted gameplay.
2. **Tier 1 (Subtle)**: Thematic environmental hints pointing toward the problem space (e.g., _"The compound gate is secured with a physical padlock."_).
3. **Tier 2 (Directional)**: Spatial orientation hints (e.g., _"The generator building is on the east side of the courtyard."_).
4. **Tier 3 (Specific)**: Actionable operational guidance (e.g., _"Open the fuel valve, connect the battery, release the emergency stop…"_).

- Any progress resets the hint tier and timer to preserve player agency.

---

## Decision Terminal & Ending Protocols

Located in the Control Room overlooking the facility courtyard (`(-2, 1.1, 23.5)`), the Central Command Terminal presents three mutually exclusive protocols. It stays locked until the encounter has been survived:

1. **Protocol Omega — SILENCE** (`SILENCE`)
   - _Requirement_: The encounter survived and the terminal reached.
   - _Action_: Emergency carrier disconnect and memory buffer wipe.
   - _Outcome_: The loop is severed, the entity dissipates, and Station Echo goes silent forever.

2. **Protocol Sigma — RESPONSE** (`RESPONSE`)
   - _Requirement_: Demodulated anomalous transmission (`FirstTransmissionDecoded`) + aligned rooftop antenna (`AntennaAligned`) + source analysed + rooftop circuit energized.
   - _Action_: Reverse-phase telemetry burst transmitted into the dark.
   - _Outcome_: An acknowledgment pulse is fired outward; an unknown receiver acknowledges station coordinates.

3. **Protocol Delta — ARCHIVE** (`ARCHIVE`)
   - _Requirement_: Local loop source confirmed (`LocalLoopResultRevealed`) + archive located + historical anomaly file read (`ArchiveEvidenceDiscovered`).
   - _Action_: High-density magnetic tape extraction of raw carrier signal before physical disconnect.
   - _Outcome_: The evidence is safely extracted onto physical media for future investigation.

---

## Post-Completion Debriefing & Exploration

Following the cinematic conclusion:

- **Audit Debriefing**: Summarizes playtime, narrative facts unlocked, readable documents discovered, and checkpoints reached.
- **Restart Mission**: Cleanly resets all state, systems, inventory, and doors to Chapter 1 Arrival at the spawn point.
- **Continue Exploring**: Re-enables player traversal in the solved facility with objectives cleared for unrestricted lore investigation. The chosen ending stays recorded; another needs a restart.
