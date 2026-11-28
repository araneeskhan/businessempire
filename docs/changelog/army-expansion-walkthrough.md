# Army Expansion Walkthrough

The Army system has been significantly expanded with quality-of-life improvements and new progression mechanics:

### 1. Barracks & Training
- **Discharge Troops**: Added a new "Discharge" tab to the Barracks section. If you have too many low-tier troops eating up your supplies, you can now instantly dismiss them to lower your upkeep.
- **Max Training**: A new "Max" button exists on every troop's training card, letting you instantly dial the stepper to the absolute maximum you can afford (limited by queue slots, money, and supplies).

### 2. Hospital
- **Heal All Wounded**: Added a global "Heal All Wounded" button at the top of the Hospital. Tapping this will instantly calculate the maximum affordable healing across all troop types and queue them up in a single tap.

### 3. War Room & Attack Planner
- **Army Presets**: You can now save your current force composition as a "Preset" directly from the Attack Planner modal. It will appear as a golden button above the suggest forces controls. Long-press a preset to delete it.
- **Threat Meter**: The "Win Chance" label has been upgraded into a visual Threat Meter with a `Bar3D` gauge, using dynamic colors (Green >60%, Orange >35%, Red <35%) to clearly indicate how safe the raid is.

### 4. Heroes & Veterancy
- **Battle XP System**: Winning a battle now awards Hero XP to all heroes currently active in your roster. 
- **Veterancy Level**: For every 100 XP gained, a hero gains a "Veterancy Level" which multiplies their base stats by +1%. This stacks cleanly on top of their normal money-based leveling and star rating. 
- **Hero Roster UI**: The Hero Roster now clearly displays a hero's current XP and Veterancy Level using the `Chip` component, making it much easier to track combat progression.

All new fields (`heroXp`, `armyPresets`) are securely synced to the cloud via the 5-minute timer. All test suites pass.
