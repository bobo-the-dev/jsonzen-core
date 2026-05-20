import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'json/index': 'src/json/index.ts',
    'jwt/index': 'src/jwt/index.ts',
    'query/index': 'src/query/index.ts',
    'convert/index': 'src/convert/index.ts',
    'crypto/index': 'src/crypto/index.ts',
    'share/index': 'src/share/index.ts',
    'tools/index': 'src/tools/index.ts',
    'types/index': 'src/types/index.ts',
    'config/index': 'src/config/index.ts',
  },
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  sourcemap: true,
  target: 'node20',
  splitting: false,
  treeshake: true,
});
