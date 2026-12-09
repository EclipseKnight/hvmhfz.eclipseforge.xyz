# Site icons: sources and licences

The small one-colour icons the site draws beside text (`css/styles.css`, "Site icons": the `.ic` classes and the
automatic Discord and download marks). Each file is used as a CSS mask, so it takes the colour of the text next to
it; only its shape matters. They are decorative (`aria-hidden`): the text beside them carries the meaning.

| Files | Source | Licence |
|---|---|---|
| `android.svg`, `discord.svg`, `github.svg`, `linux.svg`, `steamdeck.svg` | [Simple Icons](https://simpleicons.org/) 16.40.0 (npm `simple-icons`, `icons/<name>.svg`), unchanged | CC0 1.0 (public domain). The logos stay their owners' trademarks; we use them only to name the platform or service beside its name. |
| `windows.svg` | Drawn for this site (four squares, 24x24): Simple Icons dropped the Microsoft logos | ours, same licence as the site |
| `arrow-right-left.svg`, `book-open.svg`, `circle-help.svg`, `circle-user.svg`, `compass.svg`, `database.svg`, `download.svg`, `external-link.svg`, `info.svg`, `route.svg`, `server.svg`, `users.svg`, `wrench.svg` | [Lucide](https://lucide.dev/) 1.89.0 (npm `lucide-static`, `icons/<name>.svg`), unchanged (each keeps its licence comment) | ISC; a few (compass, database, download, external-link, info, server) MIT from Feather. Full text: `LICENSE-lucide.txt` |

To add one: `npm pack simple-icons` or `npm pack lucide-static` in an empty folder, unpack it, copy
`package/icons/<name>.svg` here unchanged, add a `.ic-<name>` line in `css/styles.css` ("Site icons") and a row above.
