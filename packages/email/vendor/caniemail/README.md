# caniemail 2.0.2, vendored

`src/checks.ts` runs [caniemail](https://github.com/shellscape/caniemail) (MIT, `LICENSE`) on every email. This is
its published 2.0.2 build, copied here so that `@angleos/email` can pin its dependencies itself (design#250):

- caniemail 2.0.2, its latest release, asks for `css-what ^6.1.0`, and every css-what before 8.1.0 has open
  advisories (a deeply nested selector overflows the stack; structural delimiters are re-emitted raw). A library's
  `overrides` don't reach the apps that install it, so each app's Dependabot failed on it.
- `@angleos/email`'s `package.json` lists caniemail's runtime dependencies itself, with `css-what ^8.1.0`. It leaves
  out `@trivago/prettier-plugin-sort-imports`, which caniemail lists but never imports. caniemail reads css-what's
  `parse` and `SelectorType` only, which 8.x keeps; `tests/checks.test.mjs` runs the checks on every template.

What changed from the npm tarball: only `dist/*.js` and `dist/*.d.ts` (no source maps, their
`//# sourceMappingURL` lines removed), `data/caniemail.json` and `LICENSE` are here. The code is as published.

To update it, or to drop it once a caniemail release accepts css-what 8:

```sh
npm pack caniemail@<version> && tar xzf caniemail-<version>.tgz
rm -rf vendor/caniemail/dist vendor/caniemail/data
cp -r package/dist package/data package/LICENSE vendor/caniemail/ && rm -rf vendor/caniemail/dist/data
find vendor/caniemail/dist -name '*.map' -delete
find vendor/caniemail/dist -name '*.js' -o -name '*.d.ts' | xargs sed -i '/^\/\/# sourceMappingURL=/d'
```

Then match `dependencies` in `package.json` to its `dependencies` (the test that every package the copy imports is
listed fails until you do). To drop it, depend on `caniemail` again, import it in `src/checks.ts`, and delete this
directory.
