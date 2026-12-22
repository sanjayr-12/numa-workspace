const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier/flat');

module.exports = defineConfig([
  expoConfig,
  // Last, so formatting rules never fight Prettier.
  prettierConfig,
  {
    files: ['src/components/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/features/**',
                '@/app/**',
                '@modules/**',
                '../features/**',
                '../../features/**',
                '../app/**',
                '../../app/**',
                '../modules/**',
                '../../modules/**',
              ],
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/constants/**/*.{ts,tsx}', 'src/hooks/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/features/**',
                '@/components/**',
                '@/app/**',
                '@modules/**',
                '../features/**',
                '../../features/**',
                '../components/**',
                '../../components/**',
                '../app/**',
                '../../app/**',
                '../modules/**',
                '../../modules/**',
              ],
            },
          ],
        },
      ],
    },
  },
  {
    ignores: ['dist/*', 'android/*', '.expo/*'],
  },
]);
