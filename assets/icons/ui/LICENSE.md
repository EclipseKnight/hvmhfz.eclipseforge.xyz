# Site icons: sources and licences

The small one-colour icons the site draws beside text (`css/styles.css`, "Site icons": the `.ic` classes and the
automatic Discord, download, copy, medal and changelog topic marks). Each file is used as a CSS mask, so it takes the colour of the text next to
it; only its shape matters. They are decorative (`aria-hidden`): the text beside them carries the meaning.

| Files | Source | Licence |
|---|---|---|
| `android.svg`, `discord.svg`, `github.svg`, `linux.svg`, `playstation.svg`, `steamdeck.svg` | [Simple Icons](https://simpleicons.org/) 16.40.0 (npm `simple-icons`, `icons/<name>.svg`), unchanged | CC0 1.0 (public domain). The logos stay their owners' trademarks; we use them only to name the platform or service beside its name. |
| `windows.svg` | Drawn for this site (four squares, 24x24): Simple Icons dropped the Microsoft logos | ours, same licence as the site |
| `activity.svg`, `arrow-right-left.svg`, `award.svg`, `book-open.svg`, `bot.svg`, `bug.svg`, `calculator.svg`, `calendar.svg`, `castle.svg`, `chart-column.svg`, `circle-help.svg`, `circle-user.svg`, `compass.svg`, `copy.svg`, `crown.svg`, `database.svg`, `dices.svg`, `download.svg`, `external-link.svg`, `gamepad-2.svg`, `gift.svg`, `globe.svg`, `hammer.svg`, `history.svg`, `house.svg`, `info.svg`, `languages.svg`, `lightbulb.svg`, `map.svg`, `medal.svg`, `monitor.svg`, `package.svg`, `party-popper.svg`, `pencil-ruler.svg`, `rocket.svg`, `route.svg`, `scale.svg`, `scroll-text.svg`, `search.svg`, `server.svg`, `settings.svg`, `shield.svg`, `shield-check.svg`, `store.svg`, `swords.svg`, `target.svg`, `timer.svg`, `trophy.svg`, `user.svg`, `user-round.svg`, `users.svg`, `vote.svg`, `wrench.svg` | [Lucide](https://lucide.dev/) 1.89.0 (npm `lucide-static`, `icons/<name>.svg`), unchanged (each keeps its licence comment) | ISC; a few (calendar, compass, database, download, external-link, info, monitor, search, server, target) MIT from Feather. Full text: `LICENSE-lucide.txt` |

To add one: `npm pack simple-icons` or `npm pack lucide-static` in an empty folder, unpack it, copy
`package/icons/<name>.svg` here unchanged, add a `.ic-<name>` line in `css/styles.css` ("Site icons") and a row above.
