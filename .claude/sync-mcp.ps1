# Sync MCP config from E:\mcp\mcp-config.json into .claude/settings.local.json
param(
    [string]$McpConfigPath = "E:\mcp\mcp-config.json",
    [string]$SettingsPath = ".claude\settings.local.json"
)

$ErrorActionPreference = 'Stop'

# Read MCP config
$mcpConfig = Get-Content $McpConfigPath -Raw | ConvertFrom-Json

# Read existing settings (if any)
$existingSettings = @{}
if (Test-Path $SettingsPath) {
    $existingSettings = Get-Content $SettingsPath -Raw | ConvertFrom-Json
}

# Merge MCP servers into existing settings
$merged = [PSCustomObject]@{
    permissions = $existingSettings.permissions
    mcpServers  = $mcpConfig.mcpServers
}

# Write back as formatted JSON
$merged | ConvertTo-Json -Depth 10 | Set-Content $SettingsPath
Write-Host "Synced MCP servers from $McpConfigPath -> $SettingsPath"
