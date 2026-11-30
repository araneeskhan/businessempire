// Jest setup — scoped to game logic, not RN components.
//
// Most suites cover pure functions in src/data/** and src/store/derived.ts and
// need no mocking at all. The exception is any suite that imports gameStore
// itself (armySlice.test.ts), which pulls in zustand's persist middleware and
// therefore AsyncStorage — a native module with no implementation under Node.
// setupFiles supplies the standard in-memory mock so those suites can drive the
// real store instead of re-implementing it.
module.exports = {
  preset: 'jest-expo',
  testMatch: [
    '<rootDir>/src/data/**/*.test.ts',
    '<rootDir>/src/store/**/*.test.ts',
    '<rootDir>/src/lib/**/*.test.ts',
    // Only pure `.ts` modules that happen to live beside a component — the
    // city layout planner is the first. Component `.tsx` render tests are
    // deliberately still out of scope; nothing here mounts a tree.
    '<rootDir>/src/components/**/*.test.ts',
    // Explicit UI exceptions: ErrorBoundary.test.tsx mounts a
    //    real tree, because "does a render crash actually get caught" is not a
    //    claim you can make about a pure function. It uses react-test-renderer,
    //    which was already installed — no new dependency.
    '<rootDir>/src/components/ErrorBoundary.test.tsx',
    '<rootDir>/src/components/PlayerGuidance.test.tsx',
    '<rootDir>/src/components/HQGate.test.tsx',
    '<rootDir>/src/hooks/useGuidedView.test.ts',
    '<rootDir>/src/hooks/useWorldRegistration.test.ts',
    '<rootDir>/src/hooks/useChatNudge.test.ts',
    '<rootDir>/src/hooks/useAllianceHelpBadge.test.ts',
  ],
  setupFiles: ['<rootDir>/jest.setup.js'],
  // .claude/worktrees/* are scratch checkouts from background agent sessions
  // and can contain their own package.json, which trips Haste's module-name
  // collision detection otherwise.
  modulePathIgnorePatterns: ['<rootDir>/.claude/'],
};
