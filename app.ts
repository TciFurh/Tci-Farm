if (process.argv.includes('--jsxp')) {
  const { createServer } = await import('jsxp');
  await createServer();
} else {
  const { start } = await import('alemonjs');
  start('src/index.ts');
}
