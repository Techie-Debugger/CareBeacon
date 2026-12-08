/** @type {import('@stryker-mutator/core').PartialStrykerOptions} */
const config = {
  packageManager: 'npm',
  reporters: ['progress', 'clear-text', 'json'],
  testRunner: 'vitest',
  coverageAnalysis: 'perTest',
  ignoreStatic: true,
  mutate: [
    'src/domain/policies/emergency-prescreen.ts',
    'src/domain/policies/risk-assessment.ts',
    'src/domain/policies/clinical-hazard-rules.ts',
    'src/domain/policies/action-policy.ts',
  ],
  thresholds: {
    high: 90,
    low: 85,
    break: 85,
  },
  vitest: {
    configFile: 'vitest.mutation.config.mts',
    related: false,
  },
  concurrency: 4,
  timeoutMS: 15000,
};

export default config;
