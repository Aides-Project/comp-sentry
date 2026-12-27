# Sentry for Aides

[简体中文](README.zh-Hans.md)

## Overview

Investigate frequent errors after a release without bringing event logs into Chat. Pick a Sentry project and environment, find unresolved issues and check whether an older issue has returned. Service access requires an approved internal integration on a compatible host.

## Features

- Find unresolved errors by frequency over the last 1, 7, 14 or 30 days. Narrow the list to an exact first release. Check the issue ID, Sentry's count, first and latest occurrence times and classification. An unknown classification means Sentry supplied no recognized state.
- Inspect one issue in the same scope. Compare its first release with the latest matching event. See up to 12 redacted stack positions. Confirm before opening a source issue, mapped GitHub commit or matching Vercel deployment. A match alone cannot establish a cause or prove browser access.
- Compare counts of distinct issues that are still unresolved and were active in either of two adjacent UTC windows. The widget summarizes the latest seven days against the preceding seven. Issues active in both periods contribute to both counts. Past resolution status cannot be reconstructed from this comparison.

In **Edit widgets**, preview **Sentry unresolved issues** in small (1×1), medium (2×1, default) or large (2×2). The preview uses example counts and never contacts Sentry. The small example shows the last seven days. Larger examples also show the preceding seven days and the change.

## Getting started

1. Ask a Sentry organization Manager or Admin for a dedicated [internal integration](https://docs.sentry.io/api/guides/create-auth-token/) with read access to Issues & Events only. Get the numeric organization ID, numeric project ID and exact environment from the project owner.
2. Enable Sentry in your Area. Connect the matching organization in Aides account settings. Use the secure internal integration token field. Choose native display, the reads you need and a resource such as `12/34/production`. Enter your own IDs in place of these synthetic ones. Only add [external mappings](CONNECTION.md) you have verified.
3. Set **Project and environment** to that exact resource for **Sentry error investigation**. Leave the first release blank and choose **Find frequent errors** for seven days. Follow the next page if offered. Changing filters restarts the search on page 1. Select an issue in the current list to inspect its details. Enable both the list and detail reads for this step.
4. Choose **Compare unresolved issues** for all releases over the selected duration. For a weekly comparison, add **Sentry unresolved issues** on the same connection and resource. Choose **Check weekly trend**. The change equals the current count minus the previous count. Open the heading to return to a matching view with a seven-day window, all releases and page 1. Start the next read yourself.

## Examples

Ask “Which frequent errors first appeared in this release?” The Skill explains how to check in Aides. Keep identifiers and all results in the native view. For example, enter `app@1.2.3` as the first release on the selected project and read the frequency ranking. Verify the first release in detail. A regression may have started much earlier. The same version in another project belongs to a different search.

Each page shows up to ten issues. The host checks up to 200 issues per window. For partial results, narrow the window or check Sentry directly. An expired event may leave an issue without frames. Missing totals are unknown. For a rate limit, wait for the indicated interval. After a disconnect, recheck the organization and resource before retrying.

## Requirements

Use Aides 0.8.6 or later with presentation v4, the Sentry adapter and matching `service:1`, `ecosystemServices:2`, `serviceGroups:1` and `widgetPresentation:1` on the client and workspace host. Upgrade incompatible devices first. Live reads require network access to Sentry Cloud and a permitted organization. Your organization's service plan, retention and rate limits apply. This component has no public sign-in, self-hosted endpoint or MCP access. If access is unavailable, check eligibility with your administrator.

## Permissions

The workspace host stores the credential and uses [event:read](https://docs.sentry.io/api/permissions/) for issue and event reads. Sentry receives the selected scope, time window, filters and requested identifiers. The host discards raw messages, paths, headers, bodies, query strings and local variables from the displayed projection. The Skill cannot query the service. Results are restricted to native display, with no model access, long-term storage, indexing, embeddings, background automation or onward sharing.

Browser links use separate browser permissions. This component cannot close issues, deploy code or write releases. To stop access, remove the Area binding and disconnect the account. Revoke the token separately in Sentry. Removing the component leaves remote events intact. Review the account, resource and disabled operations after reinstalling or updating.

## Development

Use Node.js 24.12 or later. Set AIDES_COMPONENT_CLI to the absolute path of cli/index.mts in the [pinned tools checkout](https://github.com/Aides-Project/components/tree/62a415fbe88026cf3556d43ffaf778fe7aac7020). Use the CLI and SDK from that same revision. The pinned tools cover the published package. To test this unreleased source, use a matching development checkout that supports connectors/ and widget presentation v1. Before installation, check that `inspect` lists service v1, ecosystemServices v2, serviceGroups v1 and widgetPresentation v1 under hostRequirements.

~~~sh
node "$AIDES_COMPONENT_CLI" inspect
node "$AIDES_COMPONENT_CLI" validate
node "$AIDES_COMPONENT_CLI" locales
node "$AIDES_COMPONENT_CLI" test component test/fixtures/contracts.json
node --test test/*.test.mjs
node "$AIDES_COMPONENT_CLI" publication check
node "$AIDES_COMPONENT_CLI" publication check --version 1.0.0
node "$AIDES_COMPONENT_CLI" package component dist
node "$AIDES_COMPONENT_CLI" verify dist/sentry-1.0.0.zip dist/sentry-1.0.0.zip.sha256
~~~

Set AIDES_DEBUG_SERVER to a matching debug executable. Test installation in a fresh workspace without a real connection. Follow the [connection checklist](CONNECTION.md) for separate service verification.

~~~sh
node "$AIDES_COMPONENT_CLI" inspect dist/sentry-1.0.0.zip
node test/isolated.mjs dist/sentry-1.0.0.zip
node "$(dirname "$AIDES_COMPONENT_CLI")/isolated.mts" dist/sentry-1.0.0.zip
~~~

## Contributing

Follow the [contribution guide](CONTRIBUTING.md). Use synthetic fixtures. Test authorization failures and redaction, update both languages and record user-facing changes in the [changelog](CHANGELOG.md).

## License

[MIT](LICENSE) covers this component. Sentry data remains subject to its own terms and your organization's policies.
