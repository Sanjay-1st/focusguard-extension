# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.2.1] - 2026-12-12
### Fixed
- The block page says whether a site is fully blocked or its limit is used up.
- A new day starts from zero; yesterday's time can no longer block a site.
- Time counts only while Chrome is focused, and a site is blocked on its last second.
- Website names and quotes show as plain text, not as HTML.
- Adding a rule from the popup takes effect at once.
- Website names typed with capital letters or a full address now match.

### Changed
- Split the dashboard script into smaller files.
- Grouped the extension files into folders under `src/`.
- Moved the dashboard styles into their own file.

### Removed
- The `activeTab` permission, which was not needed.

## [2.2.0] - 2026-12-12
### Added
- Floating countdown on pages that have the 5 Min Limit. It can be dragged anywhere and remembers its position. The extension now needs access to web pages.
- History chart on the dashboard: columns, line or calendar heatmap, by day, week or month.
- Table of time spent per website for today, the last 7 days and the last 30 days.
- Dashboard gauges: a half-circle for each website and a column for all 5 Min Limits together.
- Dark mode toggle on the settings page; the choice is remembered.
- Change an existing rule by clicking 5 Min Limit or Full Block.
- Time per website is now saved per day, kept for 400 days.
- Popup and blocked page use one shared color theme with dark mode support.

### Changed
- The countdown on the toolbar icon was replaced by the on-page timer.
- Redesigned settings page: menu in the top bar and a three-column dashboard that fits wide screens.
- Higher text contrast, visible keyboard focus and a layout that adapts to narrow windows.
- Rules are sorted by time spent today and update live.
- Removing a rule or quote now asks for confirmation.

## [2.1.0] - 2026-11-06
### Added
- Baseline snapshot of the existing FocusGuard extension, preserved as-is before any further improvements (version matches the one already declared in `manifest.json`).
- Site blocking/limiting via popup, auto-detected current-tab domain, background time tracking, countdown block page, options page.
