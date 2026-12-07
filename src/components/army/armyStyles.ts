import { StyleSheet } from 'react-native';

export const s = StyleSheet.create({
  safe:    { flex: 1 },
  resourceRow: { flexDirection: 'row', gap: 10 },
  resourceCell: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  content: { paddingHorizontal: 12, paddingTop: 10, gap: 10 },
  scroll:  { paddingHorizontal: 12, paddingTop: 4, gap: 10 },

  flex1:  { flex: 1 },
  shrink: { flex: 1, minWidth: 0 },
  alignEnd: { alignItems: 'flex-end' },

  heroWrap: { paddingHorizontal: 12, paddingBottom: 8 },
  queueCapRow:    { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9 },
  // Portrait · name+count column · cancel — see the note above QueueRow.
  queueHead:      { flexDirection: 'row', alignItems: 'center', gap: 10 },
  deltaWrap:      { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  trainingPlan: { padding: 12, gap: 8 },
  summaryCell: { width: '31%', gap: 1 },
  heroRow:  { flexDirection: 'row', gap: 6 },
  tabsWrap: { paddingHorizontal: 12, paddingBottom: 4, paddingTop: 4 },

  cell: { alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, gap: 2 },
  pip:  { alignItems: 'center', paddingVertical: 6, paddingHorizontal: 3, gap: 1 },
  pipBar: { width: '100%', marginTop: 2 },

  row:        { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  titleRow:   { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6, marginLeft: 4 },
  tierBlock:  { gap: 10 },

  statStrip: { flexDirection: 'row', gap: 4, marginTop: 10 },

  // The recruit card's character shot. `alignItems: 'center'` rather than
  // 'flex-start' so a one-line flavour still centres against a 74px portrait
  // instead of hanging off its top edge.
  recruitHero:  { flexDirection: 'row', alignItems: 'center', gap: 12 },
  recruitPitch: { flex: 1, minWidth: 0, gap: 6 },
  // Wraps: six matchup pills never occur, but two plus a caption can exceed
  // 360dp, and a clipped "Weak vs" is worse than a second line.
  matchRow:  { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  matchPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 3 },
  upgradeVal: { flexDirection: 'row', alignItems: 'center', gap: 5 },

  compRow:  { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 2 },
  // Tighter than compRow: four star pips read as one rank, not four icons.
  starRow:  { flexDirection: 'row', gap: 3, marginTop: 3 },
  compItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },

  // Heroes. `heroHead` is `row` with a tighter gap and top alignment — a 62px
  // portrait beside three stacked lines centres badly, and the name must sit
  // level with the top of the frame.
  heroHead:  { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  bayRow:    { flexDirection: 'row', gap: 6 },
  // ⚠️ Btn3D's content wrapper is a ROW. Without `flexDirection: column` the
  // portrait and its label sit side by side, which leaves the label 43px of a
  // 95px bay and ellipsises "TAP TO FILL" — measured at 360dp. `alignSelf:
  // stretch` on both the content box and the label is what makes the column
  // take the button's full width rather than shrink-wrapping the 40px disc.
  bay: {
    alignSelf: 'stretch', flexDirection: 'column', alignItems: 'center',
    paddingVertical: 8, paddingHorizontal: 4, gap: 4,
  },
  bayLabel: { alignSelf: 'stretch' },
  // A recessed hole, so an empty bay reads as a socket rather than a blank
  // button. Circular to match the portrait it is waiting for.
  bayHole: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.28)',
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.16)',
  },
  // Wraps at 360dp: "+2.4% attack +1.8% defense +3.1% health" is ~34 characters
  // and a clipped percentage is worse than a second line.
  contribRow:  { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  emptyRoster: { alignItems: 'center', gap: 10 },
  haulRow:     { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 2 },
  haulItem:    { alignItems: 'center', gap: 2, width: 60 },

  stepperWrap: { gap: 6 },
  presetRow:   { flexDirection: 'row', gap: 6 },
  // The espionage rung row. `flex: 1` on three buttons rather than fixed
  // widths: the longest sub-label ("Unlocks estimate") has to survive 360dp,
  // and `Btn3D`'s content wrapper is a ROW, so the column direction is
  // explicit — the same trap the hero equip bays document.
  presetRow2:       { flexDirection: 'row', gap: 6, marginTop: 10 },
  presetBtn:        { flex: 1, minWidth: 0 },
  presetBtnContent: { flexDirection: 'column', alignSelf: 'stretch', alignItems: 'center', gap: 1, paddingVertical: 5, paddingHorizontal: 2 },
  stepper:     { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepperVal:  { flex: 1, minWidth: 54 },

  plannerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },

  wellPad:  { paddingVertical: 8, paddingHorizontal: 10, gap: 3 },
  warnWell: { paddingVertical: 8, paddingHorizontal: 10, gap: 2 },

  chip: { paddingHorizontal: 7, paddingVertical: 2 },
  chipCompact: { paddingHorizontal: 4, paddingVertical: 2 },
  dim:  { opacity: 0.55 },

  mt4:  { marginTop: 4 },
  mt6:  { marginTop: 6 },
  mt8:  { marginTop: 8 },
  mt10: { marginTop: 10 },

  // Battle report — metadata strip, "vs" banner, comparison table
  reportMeta:  { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8 },

  vsSplit:     { flexDirection: 'row', gap: 6 },
  vsHalf:      { flex: 1 },
  vsHalfInner: { alignItems: 'center', gap: 4, paddingVertical: 12, paddingHorizontal: 6 },
  // Stretched over both halves and vertically centred, so the verdict badge
  // sits on the seam rather than inside either combatant's card.
  vsVerdict:   { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0,
                 alignItems: 'center', justifyContent: 'center' },

  compareHead:      { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 10 },
  compareRow:       { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 10 },
  // A flat low-alpha wash, so the stripe darkens correctly on both the steel
  // (dark) and paper (light) panel materials without needing a theme lookup.
  compareRowAlt:    { backgroundColor: 'rgba(0,0,0,0.13)' },
  compareCell:      { flex: 1 },
  compareLabelCell: { flex: 1 },

  spoilsRow:   { flexDirection: 'row', alignItems: 'center', gap: 12 },

  sectorList:   { gap: 10 },
  sectorGrid:   { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statsRow:     { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 6 },
  stat:         { flex: 1, alignItems: 'center', gap: 2 },

  bottomPad: { height: 24 },

  // ── War Room · Targets ─────────────────────────────────────────────────────
  // GEOMETRY ONLY. Every colour these rules used to carry — a cream briefing
  // card, three pastel stat pods with three hand-written dark twins, a mint
  // counter box and a lilac recon callout, ~30 literals in all — now comes from
  // a `Material` via `Well` / `Surface3D`, so the whole tab follows the theme
  // without a single `isDark` branch.
  targetDossierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  targetTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  verdictPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },

  targetStatGrid: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 2,
    marginBottom: 4,
  },
  targetStatPod: {
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 2,
  },
  targetStatEyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },

  reconCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  // Heroes. GEOMETRY ONLY — every face, border and extrusion in this section
  // used to be a pair of literal palettes chosen by `isDark`: four stat pips,
  // three buff pods, three odds pods, the swap advisory, the dual-track well
  // and the empty bay hole, all hand-painted twice. They are `Well`s now, so
  // the theme is followed by construction and these rules only decide spacing.
  heroBuffGrid: { flexDirection: 'row', gap: 6, marginTop: 8, marginBottom: 4 },
  // Shared by the stat pips, the buff pods and the odds pods — three rows that
  // are read as the same kind of readout and were three different boxes.
  heroStatPip:     { paddingVertical: 6, paddingHorizontal: 4, alignItems: 'center', gap: 3 },
  heroStatEyebrow: { flexDirection: 'row', alignItems: 'center', gap: 3 },

  heroSwapAdvisor:    { padding: 10 },
  heroSwapAdvisorTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },

  heroDualTrack: { paddingVertical: 8, paddingHorizontal: 10, gap: 4 },

  heroOddsGrid: { flexDirection: 'row', gap: 6, marginTop: 8 },
});
