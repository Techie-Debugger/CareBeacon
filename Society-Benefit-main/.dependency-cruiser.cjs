/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular dependencies undermine modularity and testability.',
      from: {},
      to: {
        circular: true,
      },
    },
    {
      name: 'domain-must-be-pure',
      severity: 'error',
      comment:
        'Domain layer must not depend on React, Next.js, Gemini SDK, infrastructure, application, or presentation layers.',
      from: {
        path: '^src/domain',
      },
      to: {
        path: [
          '^src/application/',
          '^src/infrastructure/',
          '^src/features/',
          '^src/components/',
          '^src/app/',
          'node_modules/(react|react-dom|next|@google/genai)',
        ],
      },
    },
    {
      name: 'application-must-not-depend-on-infrastructure-or-ui',
      severity: 'error',
      comment: 'Application use cases depend on ports/domain, never infrastructure or UI.',
      from: {
        path: '^src/application',
      },
      to: {
        path: [
          '^src/infrastructure/',
          '^src/features/',
          '^src/components/',
          '^src/app/',
          'node_modules/(react|react-dom|next|@google/genai)',
        ],
      },
    },
    {
      name: 'client-ui-must-not-import-server-infrastructure',
      severity: 'error',
      comment: 'Presentation layers must not import server-only infrastructure or Gemini SDK.',
      from: {
        path: '^src/(components|features)',
      },
      to: {
        path: ['^src/infrastructure/', '^src/app/api/', 'node_modules/@google/genai'],
      },
    },
    {
      name: 'no-cross-feature-private-imports',
      severity: 'error',
      comment: 'Features may only import other features through their index barrel if needed.',
      from: {
        path: '^src/features/([^/]+)/',
      },
      to: {
        path: '^src/features/(?!$1/)[^/]+/.+',
        pathNot: '^src/features/[^/]+/index\\.ts$',
      },
    },
  ],
  options: {
    doNotFollow: {
      path: 'node_modules',
    },
    tsPreCompilationDeps: true,
    tsConfig: {
      fileName: 'tsconfig.json',
    },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
    },
    reporterOptions: {
      text: {
        highlightFocused: true,
      },
    },
  },
};
