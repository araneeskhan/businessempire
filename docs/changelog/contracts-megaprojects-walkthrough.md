
### 12.4 Contracts Rivalry & Sabotage
- **Rivalry Penalty**: Mapped out rivalries in FACTION_RIVALS. When a contract completes, the rival faction loses 5 reputation points. The player is explicitly warned of this in the ContractBriefingModal.
- **Sabotage Window**: Speed Rush contracts left sitting on the board past their 50% term mark are now "poached" (removed and replaced). When a contract approaches this window (last 25%), an alert tag ?? AT RISK OF BEING POACHED replaces its normal term label in the offer card.

### 12.5 Mega-Projects Public Approval
- **Protest Events**: Defined PROJECT_OPPOSITION tracking localized protest events for each mega-project phase. Protests pause construction progress at a specific threshold.
- **Resolution Options**: Players can choose to resolve protests via clean PR Campaign (Cash), Political Pressure (Political Capital), or Forcing Through (Heat). Ignored protests delay the project by a fixed duration but do not regress progress.
- **UI Integration**: Updated MegaProjectCard to surface the protest pause state and the three interactive resolution paths. 
- **Persistence**: Added migration path (SAVE_VERSION bumped to 23) in saveMigration.ts to seamlessly deserialize the new MegaProjectState keys.
