# PR to Markdown

Chrome extension that extracts review comments from a GitHub pull request and converts them into a markdown prompt you can paste into an LLM to action on.

## Install

1. Go to `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked** and select this folder

## Usage

1. Navigate to any GitHub PR page
2. Click the extension icon
3. Click **Extract Review Comments**
4. Click **Copy to Clipboard**
5. Paste into your LLM of choice

The extension extracts all inline review comments (Copilot, human reviewers, bots) and formats them as an actionable prompt grouped by file, filtering out PR overview summaries.

## How it works

- Parses embedded JSON props from GitHub's React components (`discussion_r*` elements) for clean structured data
- Falls back to DOM extraction from `.review-thread-component` thread containers
- Filters out Copilot PR overview/summary blobs — only actionable inline comments come through
- Groups comments by file path with line references and diff context when available
