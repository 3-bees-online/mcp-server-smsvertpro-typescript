<p align="center">
  <img src="logo.png" alt="SMS Vert Pro" width="220" />
</p>

# SMS Vert Pro — MCP Server (TypeScript)

MCP server in TypeScript to send professional SMS via [SMS Vert Pro](https://www.smsvertpro.com) from an MCP client: Claude Desktop, Claude Code, Cursor, Windsurf, etc.

> Also available in [Python](https://github.com/3-bees-online/mcp-server-smsvertpro-python) and [PHP](https://github.com/3-bees-online/mcp-server-smsvertpro-php). A hosted version needs no installation: [https://www.smsvertpro.com/mcp/](https://www.smsvertpro.com/serveur-mcp-sms-heberge.php).

## Quick Start

```bash
SMSVERTPRO_API_TOKEN=your_token npx @3-bees-online/mcp-server-smsvertpro
```

That's it. No git clone, no build step.

## Prerequisites

1. **Node.js 18+**
2. **A SMS Vert Pro account** — [free signup](https://www.smsvertpro.com/espace-client/?type=1) (10 free SMS)
3. **An API Bearer token** — generate it in the [API documentation](https://www.smsvertpro.com/api/doc-v2.php) once logged in to your account, or with the `generate_token` request

## Configuration

### Claude Desktop

Add to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "smsvertpro": {
      "command": "npx",
      "args": ["@3-bees-online/mcp-server-smsvertpro"],
      "env": {
        "SMSVERTPRO_API_TOKEN": "your_api_token"
      }
    }
  }
}
```

### Claude Code (CLI)

```bash
claude mcp add smsvertpro -e SMSVERTPRO_API_TOKEN=your_api_token -- npx @3-bees-online/mcp-server-smsvertpro
```

### Cursor / Windsurf

Add the MCP configuration in your editor settings, pointing to `npx @3-bees-online/mcp-server-smsvertpro` with the `SMSVERTPRO_API_TOKEN` environment variable.

## Available Tools (10)

| Tool | Description |
|---|---|
| `send_sms` | Send an SMS, immediate or scheduled (`delay`); a scheduled send stays cancellable |
| `check_credits` | Check SMS credit balance |
| `get_delivery_report` | Delivery report for a campaign |
| `get_responses` | SMS replies received (2-way SMS) |
| `verify_number` | Check the format of the numbers in a contact list |
| `get_blacklist` | Unsubscribe list (STOP) |
| `generate_otp` | Send a 6-digit OTP code, valid for 5 minutes |
| `verify_otp` | Verify an OTP code (OTP_TRUE, OTP_FALSE with remaining attempts, OTP_VERIFIED for a code already used) |
| `cancel_sms` | Cancel a scheduled SMS or campaign that has not left yet |
| `count_sms_parts` | Count the SMS parts of a text as the API will send it (accents converted), without sending anything |

## Usage Examples

Once the MCP server is connected, simply ask your AI agent:

- *"Send an SMS to 33612345678 to announce our spring sale -20%"*
- *"How many SMS credits do I have left?"*
- *"Check if the SMS from campaign 12345 was delivered"*
- *"Send an OTP code to 33698765432 to confirm the signup"*
- *"Cancel the SMS you scheduled for tonight"*

The AI agent will automatically use the right tools with the right parameters.

## Phone Number Format

Phone numbers must be in **international format without `+`**:
- France: `33612345678` (not `0612345678`, not `+33612345678`)
- Belgium: `32470123456`
- Switzerland: `41791234567`

## Security

- Input validation (phone numbers, sender, OTP codes, dates)
- Your API token stays on your machine, never shared with the AI agent
- The server only communicates with `https://www.smsvertpro.com/api/v2/`
- A commercial SMS must end with `STOP 36173` (legal requirement). On the marketing route it is added if missing; better write it yourself so the length is right

## Local Development

```bash
git clone https://github.com/3-bees-online/mcp-server-smsvertpro-typescript.git
cd mcp-server-smsvertpro-typescript
npm install
npm run build
SMSVERTPRO_API_TOKEN=your_token npm start
```

## Links

- [SMS Vert Pro](https://www.smsvertpro.com)
- [API V2 Documentation](https://www.smsvertpro.com/api/doc-v2.php)
- [AI Integration Guide](https://www.smsvertpro.com/integration-ia/)
- [Pricing](https://www.smsvertpro.com/tarifs/)
- [Python version](https://github.com/3-bees-online/mcp-server-smsvertpro-python)
- [PHP version](https://github.com/3-bees-online/mcp-server-smsvertpro-php)

## License

MIT — See [LICENSE](LICENSE)
