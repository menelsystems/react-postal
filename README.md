# Standard Letter packages

JavaScript packages for sending paper letters, by Standard Letter Company.

| Package                                     | What it does                                                      |
| ------------------------------------------- | ----------------------------------------------------------------- |
| [`react-postal`](packages/react-postal)     | Write paper letters in React and render them to print-ready PDFs. |
| [`standardletter`](packages/standardletter) | Send those letters with the Standard Letter Company API.          |

## Development

```sh
mise install
pnpm install
pnpm check
```

`pnpm check` builds, lints and tests every package.

To release, change the `version` in a package's `package.json` and merge it. Then run the [Publish workflow](https://github.com/menelsystems/standardletter-sdks/actions/workflows/publish.yml), which publishes every version that is not on npm yet.

MIT licensed.
