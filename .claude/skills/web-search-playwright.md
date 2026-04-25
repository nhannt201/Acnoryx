---
name: web-search-playwright
description: Fallback internet search using Playwright browser automation when WebSearch returns no results. Supports DuckDuckGo, Google, Cốc Cốc, and Bing. Extracts DOM content from JS-heavy sites that standard HTTP fetch cannot handle.
type: skill
trigger: user asks to search the internet but WebSearch fails or returns empty results; OR user needs to access specific websites requiring browser rendering
---

# Playwright Web Search Skill

## When to use
- `WebSearch` returns no useful results or times out
- User needs to read content from JS-heavy sites (React/Vue apps, SPAs)
- User needs to interact with dynamic web content (forms, login, pagination)
- User needs to access search engines directly for specific queries

## Search Engine URLs
| Engine | URL | Notes |
|--------|-----|-------|
| DuckDuckGo | `https://www.duckduckgo.com/` | **Most reliable** — no CAPTCHA, clean DOM |
| Google | `https://www.google.com/search?q=` | May show CAPTCHA |
| Cốc Cốc | `https://coccoc.com/search#query=` | Vietnamese search engine |
| Bing | `https://www.bing.com/search?q=` | Good fallback option |

## Tested Workflow (verified 2026-04-25)

### Step 1: Navigate to DuckDuckGo
```
mcp_playwright_browser_navigate(url="https://www.duckduckgo.com/")
```

### Step 2: Find search box and type query
```
# First snapshot to find element refs
mcp_playwright_browser_snapshot()

# Type in the combobox (ref=e22 on DDG homepage)
mcp_playwright_browser_type(ref="e22", text="your search query here", submit=True)

# Wait for results to load
mcp_playwright_browser_wait_for(time=3)
```

### Step 3: Extract search results from snapshot
From the snapshot, extract:
- **Result titles**: `heading` elements with level 2 inside `article` elements
- **URLs**: `/url` property on link elements
- **Snippets**: `generic` text paragraphs below headings
- **Related searches**: list items under "Searches related to..." section

### Step 4: Click into specific results (optional)
```
# Find the result link in snapshot, click it
mcp_playwright_browser_click(ref="<link-ref-from-snapshot>")

# Then snapshot the target page for content extraction
mcp_playwright_browser_snapshot()
```

## Key Element Refs (DuckDuckGo Homepage)
| Element | Ref | Purpose |
|---------|-----|---------|
| Search combobox | `e22` | Type search query here |
| Search button | `e29` | Click to submit |
| Menu button | `e53` | Open settings menu |

## Tips for best results
- **Always use `snapshot()` before `type()`/`click()`** — refs change per session
- DuckDuckGo is most reliable (no CAPTCHA, clean DOM structure)
- Use `wait_for(time=2)` after search to let JS render results
- For pagination, look for "More results" button or page number links
- If Google shows CAPTCHA, immediately switch to DuckDuckGo

## Error handling
- If navigation fails: retry once, then try alternative engine
- If no results found: suggest alternative keywords or spelling
- If CAPTCHA appears: inform user and fall back to DuckDuckGo
- For JS-heavy sites (React apps): use `snapshot()` instead of HTTP fetch

## Example: Search for "Claude Code MCP servers"
```python
# 1. Navigate
mcp_playwright_browser_navigate("https://www.duckduckgo.com/")

# 2. Type and submit
mcp_playwright_browser_snapshot()  # get refs
mcp_playwright_browser_type(ref="e22", text="Claude Code MCP servers")
mcp_playwright_browser_press_key("Enter")

# 3. Wait and extract
mcp_playwright_browser_wait_for(time=3)
snapshot = mcp_playwright_browser_snapshot()
# Parse snapshot YAML for article elements with headings and URLs
```

## Example: Navigate to a result
```python
# From search results, find the link ref and click it
mcp_playwright_browser_click(ref="e165")  # example GitHub link ref
snapshot = mcp_playwright_browser_snapshot()  # extract page content
```
