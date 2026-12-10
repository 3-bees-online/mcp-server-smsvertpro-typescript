#!/usr/bin/env node
/**
 * SMS Vert Pro — MCP Server (TypeScript)
 *
 * 9 tools for AI agents to send professional SMS via SMS Vert Pro.
 *
 * Prerequisites:
 *   1. Node.js 18+
 *   2. Create a free account at https://www.smsvertpro.com
 *   3. Generate your API Bearer token
 *   4. Set the SMSVERTPRO_API_TOKEN environment variable
 *
 * Usage:
 *   SMSVERTPRO_API_TOKEN=your_token npx @3-bees-online/mcp-server-smsvertpro
 *
 * @link https://www.smsvertpro.com/api-smsvertpro/
 * @link https://www.smsvertpro.com/integration-ia/
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

// ─── Configuration ───────────────────────────────────────────────

const API_URL = "https://www.smsvertpro.com/api/v2/";
const API_TIMEOUT = 30_000;
const PHONE_REGEX = /^\d{10,15}$/;
const SENDER_REGEX = /^[a-zA-Z0-9 ]{1,11}$/;
const DELAY_REGEX = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/;
const OTP_CODE_REGEX = /^\d{4,8}$/;
const CAMPAIGN_ID_REGEX = /^[\w\-]+$/;
const MAX_MESSAGE_LENGTH = 918;

const apiToken = process.env.SMSVERTPRO_API_TOKEN?.trim();
if (!apiToken) {
  console.error(
    "[ERROR] SMSVERTPRO_API_TOKEN environment variable is not set.\n" +
      "Create an account at https://www.smsvertpro.com and generate your API token."
  );
  process.exit(1);
}

// ─── Validation ──────────────────────────────────────────────────

function validatePhone(number: string): string {
  const cleaned = number.trim().replace(/^\+/, "");
  if (!PHONE_REGEX.test(cleaned)) {
    throw new Error(
      `Invalid phone number: '${number}'. Expected: 10-15 digits without '+' (e.g. 33612345678)`
    );
  }
  return cleaned;
}

function validateSender(sender: string): string {
  const trimmed = sender.trim();
  if (!SENDER_REGEX.test(trimmed)) {
    throw new Error(
      `Invalid sender: '${sender}'. Max 11 alphanumeric characters.`
    );
  }
  return trimmed;
}

function validateCampaignId(id: string): string {
  const trimmed = id.trim();
  if (!trimmed || !CAMPAIGN_ID_REGEX.test(trimmed)) {
    throw new Error(`Invalid campaign ID: '${id}'`);
  }
  return trimmed;
}

// ─── API Helper ──────────────────────────────────────────────────

async function callApi(
  payload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), API_TIMEOUT);

    const { request: endpoint, ...body } = payload as { request?: string } & Record<string, unknown>;
    const url = API_URL.replace(/\/$/, "") + "/" + (endpoint ?? "");

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiToken}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    clearTimeout(timeout);

    const data = await response.json();
    return data as Record<string, unknown>;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return { status: "ERROR", error: "API timeout (30s)" };
    }
    return {
      status: "REQUEST_ERROR",
      error: "API request failed",
    };
  }
}

// ─── MCP Server ──────────────────────────────────────────────────

const server = new McpServer({
  name: "smsvertpro",
  version: "1.0.3",
});

// ─── Tool: send_sms ──────────────────────────────────────────────

server.tool(
  "send_sms",
  `Send an SMS to one or more recipients via SMS Vert Pro.
Phone numbers must be in international format without '+' (e.g. 33612345678).
One SMS holds 160 chars; longer messages are split into 153-char parts, each billed (count_sms_parts gives the exact count).
Before sending to more than 10 numbers, show the user the text, the number of recipients and the cost, then wait for their approval.
IMPORTANT: a commercial SMS must end with 'STOP 36173' (legal requirement). On the marketing route it is added if missing; better write it yourself so the length is right.
A scheduled send (delay) stays cancellable with cancel_sms until its time.`,
  {
    to: z.array(z.string()).describe("List of recipient phone numbers (e.g. ['33612345678'])"),
    message: z.string().describe("SMS text content"),
    sender: z.string().describe("Sender name (max 11 alphanumeric chars)"),
    delay: z
      .string()
      .optional()
      .describe("Scheduled send time (optional). Format: 'YYYY-MM-DD HH:MM'"),
  },
  async ({ to, message, sender, delay }) => {
    if (!to.length) {
      return { content: [{ type: "text", text: "Error: no recipients provided." }] };
    }

    let validatedRecipients: string[];
    try {
      validatedRecipients = to.map(validatePhone);
      sender = validateSender(sender);
    } catch (e) {
      return {
        content: [{ type: "text", text: `Validation error: ${(e as Error).message}` }],
      };
    }

    const trimmedMessage = message.trim();
    if (!trimmedMessage) {
      return { content: [{ type: "text", text: "Error: message is empty." }] };
    }
    if (trimmedMessage.length > MAX_MESSAGE_LENGTH) {
      return {
        content: [
          {
            type: "text",
            text: `Error: message too long (${trimmedMessage.length} chars, max ${MAX_MESSAGE_LENGTH}).`,
          },
        ],
      };
    }

    const payload: Record<string, unknown> = {
      request: "send_sms",
      message: { sender, text: trimmedMessage },
      recipients: validatedRecipients,
    };

    if (delay) {
      const trimmedDelay = delay.trim();
      if (!DELAY_REGEX.test(trimmedDelay)) {
        return {
          content: [{ type: "text", text: "Error: invalid date format. Expected: 'YYYY-MM-DD HH:MM'" }],
        };
      }
      (payload.message as Record<string, unknown>).delay = trimmedDelay + ":00";
      (payload.message as Record<string, unknown>).delay_cancel = true;
    }

    const result = await callApi(payload);

    if (result.status === "SEND_OK") {
      return {
        content: [
          {
            type: "text",
            text: `SMS sent successfully.\nCampaign ID: ${result.id ?? "?"}\nRemaining credits: ${result.credits ?? "?"}\nSMS count: ${result.nbsms ?? "?"}\nDate: ${result.date ?? "?"}`,
          },
        ],
      };
    }

    return {
      content: [
        { type: "text", text: `Send error: ${result.status ?? "Unknown"}` },
      ],
    };
  }
);

// ─── Tool: check_credits ─────────────────────────────────────────

server.tool(
  "check_credits",
  "Check the remaining SMS credit balance. 1 credit = 1 SMS of 160 characters.",
  {},
  async () => {
    const result = await callApi({ request: "credits" });
    if (result.credits !== undefined) {
      return {
        content: [{ type: "text", text: `Balance: ${result.credits} SMS credits available.` }],
      };
    }
    return { content: [{ type: "text", text: `Error: ${result.status ?? "Unknown"}` }] };
  }
);

// ─── Tool: get_delivery_report ───────────────────────────────────

server.tool(
  "get_delivery_report",
  "Get the delivery report for a sent SMS campaign.",
  {
    campaign_id: z.string().describe("The campaign ID returned by send_sms"),
  },
  async ({ campaign_id }) => {
    try {
      campaign_id = validateCampaignId(campaign_id);
    } catch (e) {
      return {
        content: [{ type: "text", text: `Validation error: ${(e as Error).message}` }],
      };
    }
    const result = await callApi({ request: "reports", campaign_id });
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

// ─── Tool: get_responses ─────────────────────────────────────────

server.tool(
  "get_responses",
  "Get SMS replies received for a campaign (2-way SMS).",
  {
    campaign_id: z.string().describe("The campaign ID"),
  },
  async ({ campaign_id }) => {
    try {
      campaign_id = validateCampaignId(campaign_id);
    } catch (e) {
      return {
        content: [{ type: "text", text: `Validation error: ${(e as Error).message}` }],
      };
    }
    const result = await callApi({ request: "responses", campaign_id });
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

// ─── Tool: verify_number ─────────────────────────────────────────

server.tool(
  "verify_number",
  "Verify phone number format for a contact list (syntax, length, country code).",
  {
    list_id: z.string().describe("The contact list ID to verify"),
  },
  async ({ list_id }) => {
    const cleaned = list_id.trim();
    if (!cleaned || !CAMPAIGN_ID_REGEX.test(cleaned)) {
      return {
        content: [{ type: "text", text: `Error: invalid list ID: '${list_id}'` }],
      };
    }
    const result = await callApi({
      request: "verify_numbers",
      liste_id: cleaned,
      action: "check",
    });
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

// ─── Tool: get_blacklist ─────────────────────────────────────────

server.tool(
  "get_blacklist",
  "Get the list of phone numbers that sent STOP (unsubscribed). These numbers will no longer receive marketing SMS.",
  {},
  async () => {
    const result = await callApi({ request: "blacklist" });
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

// ─── Tool: generate_otp ─────────────────────────────────────────

server.tool(
  "generate_otp",
  "Generate a 6-digit code and send it by SMS for two-factor authentication. The code is valid for 5 minutes; only one pending code per number (otherwise OTP_ALREADY_EXIST). The send counts as one SMS. Next step: ask the user for the code, then call verify_otp with the same number.",
  {
    to: z.string().describe("Recipient phone number in international format (e.g. '33612345678')"),
    sender: z.string().describe("Sender name"),
  },
  async ({ to, sender }) => {
    try {
      to = validatePhone(to);
      sender = validateSender(sender);
    } catch (e) {
      return {
        content: [{ type: "text", text: `Validation error: ${(e as Error).message}` }],
      };
    }

    const result = await callApi({ request: "generate_otp", gsm: to, sender });

    // API response: status OK and result OTP_SENT
    if (result.status === "OK" && result.result === "OTP_SENT") {
      return {
        content: [
          {
            type: "text",
            text: `OTP code sent via SMS to ${to}. Ask the user to enter the received code.`,
          },
        ],
      };
    }
    return { content: [{ type: "text", text: `OTP error: ${result.status ?? "Unknown"}` }] };
  }
);

// ─── Tool: verify_otp ────────────────────────────────────────────

server.tool(
  "verify_otp",
  "Verify the OTP code entered by the user. Results: OTP_TRUE (correct code, user authenticated), OTP_FALSE (wrong or expired code, with the remaining attempts), OTP_VERIFIED (code already validated before: do not accept it a second time). The code is cancelled after 5 wrong attempts; then call generate_otp again. Costs no credits.",
  {
    to: z.string().describe("Recipient phone number used during generation"),
    code: z.string().describe("The OTP code entered by the user"),
  },
  async ({ to, code }) => {
    try {
      to = validatePhone(to);
    } catch (e) {
      return {
        content: [{ type: "text", text: `Validation error: ${(e as Error).message}` }],
      };
    }

    const trimmedCode = code.trim();
    if (!OTP_CODE_REGEX.test(trimmedCode)) {
      return {
        content: [{ type: "text", text: "Error: invalid OTP code. Expected: 4-8 digits." }],
      };
    }

    const result = await callApi({ request: "verify_otp", gsm: to, code: trimmedCode });

    // API responses: status OK + result OTP_TRUE (correct) or OTP_VERIFIED (already used),
    // status OTP_FALSE (wrong or expired, with remaining_attempts while the code is pending)
    const status = result.status as string;
    const verdict = result.result as string | undefined;
    if (status === "OK" && verdict === "OTP_TRUE") {
      return { content: [{ type: "text", text: "OTP code valid. Identity confirmed." }] };
    }
    if (status === "OK" && verdict === "OTP_VERIFIED") {
      return {
        content: [
          {
            type: "text",
            text: `OTP code REJECTED: this code was already validated on ${result.verified_at ?? "?"} and cannot be reused. Call generate_otp to send a new one.`,
          },
        ],
      };
    }
    if (status === "OTP_FALSE") {
      const remaining = result.remaining_attempts;
      let text = "OTP code invalid or expired.";
      if (typeof remaining === "number") {
        text = remaining > 0
          ? `OTP code invalid. Remaining attempts: ${remaining}.`
          : "OTP code invalid. No attempts left: the code is cancelled, call generate_otp to send a new one.";
      }
      return { content: [{ type: "text", text }] };
    }
    return {
      content: [{ type: "text", text: `OTP error: ${status ?? "Unknown"}` }],
    };
  }
);

// ─── Tool: cancel_sms ────────────────────────────────────────────

server.tool(
  "cancel_sms",
  `Cancel a scheduled SMS or an entire campaign that has not left yet.
Only pending scheduled SMS can be cancelled. Credits are automatically refunded.
IMPORTANT: campaign_id is ALWAYS required (returned by send_sms).
To cancel a specific SMS, also provide sms_id along with campaign_id.`,
  {
    campaign_id: z.string().describe("The campaign ID (returned by send_sms). REQUIRED."),
    sms_id: z
      .string()
      .optional()
      .describe("Optional. The ID of a specific SMS to cancel within the campaign."),
  },
  async ({ campaign_id, sms_id }) => {
    try {
      campaign_id = validateCampaignId(campaign_id);
    } catch (e) {
      return {
        content: [{ type: "text", text: `Validation error: ${(e as Error).message}` }],
      };
    }

    const payload: Record<string, unknown> = { request: "cancel", campaign_id };

    if (sms_id) {
      const trimmedSmsId = sms_id.trim();
      if (!CAMPAIGN_ID_REGEX.test(trimmedSmsId)) {
        return {
          content: [{ type: "text", text: `Error: invalid SMS ID: '${sms_id}'` }],
        };
      }
      payload.sms_id = trimmedSmsId;
    }

    const result = await callApi(payload);

    if (result.status === "CANCEL_OK") {
      return {
        content: [
          {
            type: "text",
            text: `Cancellation successful.\nCredits refunded. New balance: ${result.credits ?? "?"} credits.`,
          },
        ],
      };
    }
    if (result.status === "INVALID_SMS") {
      return {
        content: [{ type: "text", text: "Error: SMS not found or already sent." }],
      };
    }
    if (result.status === "NO_SMS_FOUND") {
      return {
        content: [{ type: "text", text: "Error: no pending SMS found for this campaign." }],
      };
    }
    return {
      content: [
        {
          type: "text",
          text: `Cancellation error: ${result.status ?? "Unknown"}`,
        },
      ],
    };
  }
);

// ─── Tool: count_sms_parts ───────────────────────────────────────

// The SMS Vert Pro API converts characters outside the SMS alphabet before sending
// (accents, euro sign, typographic punctuation) and only rejects emojis. These helpers
// reproduce its conversion and counting to announce the number of billed SMS.

const EMOJI_RANGES: Array<[number, number]> = [
  [0x1f600, 0x1f64f], [0x1f300, 0x1f5ff], [0x1f680, 0x1f6ff], [0x1f700, 0x1f77f],
  [0x1f780, 0x1f7ff], [0x2600, 0x26ff], [0x2700, 0x27bf], [0x1f900, 0x1f9ff],
  [0x1fa70, 0x1faff], [0x1f1e6, 0x1f1ff],
];

// Typographic punctuation turned into plain characters (code points)
const PUNCTUATION: Record<string, string> = Object.fromEntries([
  [0x2018, "'"], [0x2019, "'"], [0x201a, "'"], [0x201b, "'"],
  [0x201c, '"'], [0x201d, '"'], [0x201e, '"'], [0x201f, '"'],
  [0x2013, "-"], [0x2014, "-"], [0x2015, "-"], [0x2026, "..."],
  [0x00a0, " "], [0x00ab, "<<"], [0x00bb, ">>"], [0x00bd, " 1/2 "], [0x00bc, " 1/4 "], [0x00be, " 3/4 "],
].map(([code, value]) => [String.fromCodePoint(code as number), value as string]));

const REPLACEMENTS: Record<string, string> = {
  "Â": "A", "Ã": "A", "Å": "A", "Ç": "C", "Ê": "E", "Ë": "E", "Ì": "I", "Í": "I",
  "Î": "I", "Ï": "I", "Ò": "O", "Ó": "O", "Ô": "O", "Õ": "O", "Ù": "U", "Ú": "U",
  "Û": "U", "Ý": "Y", "â": "a", "ã": "a", "ç": "c", "ê": "e", "ë": "e", "ì": "i",
  "í": "i", "î": "i", "ï": "i", "ð": "o", "ò": "o", "ó": "o", "ô": "o", "õ": "o",
  "ù": "u", "ú": "u", "û": "u", "ý": "y", "ÿ": "y", "€": "E", "¨": " ", "^": " ",
  "~": " ", "œ": "oe", "Œ": "OE",
};

const SMS_ALPHABET = new Set<string>([
  ..."@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?",
  ..."¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà\f{}\\[]|",
]);

// { } [ ] | \ take 2 positions and are never split between two parts
const DOUBLES = new Set<string>(["{", "}", "\\", "[", "]", "|"]);

function containsEmoji(message: string): boolean {
  for (const ch of message) {
    const code = ch.codePointAt(0) ?? 0;
    if (EMOJI_RANGES.some(([start, end]) => code >= start && code <= end)) return true;
  }
  return false;
}

function sentText(message: string): string {
  let out = "";
  for (const original of message) {
    const ch = REPLACEMENTS[PUNCTUATION[original] ?? original] ?? (PUNCTUATION[original] ?? original);
    for (const c of ch) {
      if (SMS_ALPHABET.has(c)) {
        out += c;
        continue;
      }
      // Close to the API transliteration (iconv): drop accents, keep plain ASCII
      const ascii = c.normalize("NFKD").replace(/[^\x20-\x7e]/g, "");
      out += ascii.replace(/['`~^"]/g, "");
    }
  }
  return out;
}

function positions(text: string): number[] {
  return [...text.replace(/\r\n|\r/g, "\n")].map((c) => (DOUBLES.has(c) ? 2 : 1));
}

function countSmsParts(text: string): number {
  const pos = positions(text);
  const total = pos.reduce((a, b) => a + b, 0);
  if (total === 0) return 0;
  if (total <= 160) return 1;
  let parts = 1;
  let part = 0;
  for (const p of pos) {
    if (part + p > 153) {
      parts++;
      part = 0;
    }
    part += p;
  }
  return parts;
}

server.tool(
  "count_sms_parts",
  `Compute locally how many SMS parts a message will consume, on the text as the API will send it. Sends nothing, costs no credits.
1 SMS = 160 chars (153 per part beyond); { } [ ] | \\ count as 2. Characters outside the SMS alphabet are converted at send time (â ê î ô û ç ë ï lose their accent, € becomes E, œ becomes oe): the converted text is returned.
Only emojis are rejected (EMOJI_NOT_ALLOWED), unless the option is enabled on demand by SMS Vert Pro support.`,
  {
    message: z.string().describe("The SMS text to analyze."),
  },
  async ({ message }) => {
    if (!message) {
      return { content: [{ type: "text", text: "Empty message: 0 parts, 0 chars." }] };
    }
    const chars = [...message].length;
    if (containsEmoji(message)) {
      return {
        content: [
          {
            type: "text",
            text: `WILL BE REJECTED: the message contains emojis. SMS Vert Pro rejects them by default ('EMOJI_NOT_ALLOWED').\n\nTyped characters: ${chars}\n\nRemove the emojis then call count_sms_parts again. The emoji option can be enabled on demand by SMS Vert Pro support.`,
          },
        ],
      };
    }
    const sent = sentText(message);
    if (!sent.trim()) {
      return {
        content: [
          {
            type: "text",
            text: "CANNOT BE SENT: none of these characters exists in the SMS alphabet. They would be removed at send time and the SMS would be empty. Rewrite the message in Latin characters.",
          },
        ],
      };
    }
    const billingLength = positions(sent).reduce((a, b) => a + b, 0);
    const parts = countSmsParts(sent);
    const perPart = parts <= 1 ? 160 : 153;
    let notes = "";
    if (sent !== message) notes += `\nSent text (characters outside the SMS alphabet converted automatically): ${sent}`;
    if (billingLength !== [...sent.replace(/\r\n|\r/g, "\n")].length) {
      notes += `\nBillable length: ${billingLength} positions ({ } [ ] | \\ count as 2)`;
    }
    return {
      content: [
        {
          type: "text",
          text: `Encoding: SMS alphabet (GSM-7)\nTyped characters: ${chars}${notes}\nParts (SMS): ${parts}\nCapacity per part: ${perPart} chars\n\nCost for 1 recipient in France: ${parts} credit(s). For a campaign, multiply by the number of recipients.`,
        },
      ],
    };
  }
);

// ─── Start ───────────────────────────────────────────────────────

async function main() {
  console.error("[SMS Vert Pro MCP] TypeScript server started.");
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
