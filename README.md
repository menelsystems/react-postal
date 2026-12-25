# Standard Letter packages

JavaScript packages for sending paper letters, by Standard Letter Company.

| Package                                   | What it does                                                      |
| ----------------------------------------- | ----------------------------------------------------------------- |
| [`@standardletter/react`](packages/react) | Write paper letters in React and render them to print-ready PDFs. |
| [`@standardletter/sdk`](packages/sdk)     | Send those letters with the Standard Letter Company API.          |

## Development

```sh
mise install
pnpm install
pnpm check
```

`pnpm check` builds, lints and tests every package.

Both packages always have the same version. To release, change `version` in both `package.json` files and merge it. Then push a tag with that version from `main`:

```sh
git tag v0.1.1
git push origin v0.1.1
```

The tag starts the [Publish workflow](https://github.com/menelsystems/standardletter-sdks/actions/workflows/publish.yml). It stops if the tag and both versions don't match. Otherwise it publishes both packages to npm with a signed record of the commit they were built from.

MIT licensed.
