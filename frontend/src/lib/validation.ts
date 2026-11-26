const IPV4_PART = "(25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)";
const IPV4_REGEX = new RegExp(`^${IPV4_PART}(\\.${IPV4_PART}){3}$`);
const CIDR_V4_REGEX = new RegExp(`^${IPV4_PART}(\\.${IPV4_PART}){3}/(3[0-2]|[12]?\\d)$`);
const FORBIDDEN_CHARS = /[;&|`$><(){}*?!~\\\s]/;

export interface ClientValidationResult {
  valid: boolean;
  error?: string;
  hint?: string;
}

export function validateTargetClient(raw: string): ClientValidationResult {
  const value = raw.trim();
  if (!value) {
    return { valid: false, error: "Enter a target IPv4 address or CIDR subnet." };
  }
  if (value.startsWith("-")) {
    return {
      valid: false,
      error: "Target cannot start with '-' (argument injection blocked).",
    };
  }
  if (FORBIDDEN_CHARS.test(value)) {
    return {
      valid: false,
      error: "Target contains forbidden shell characters or whitespace.",
    };
  }

  if (value.toLowerCase() === "localhost" || value === "::1") {
    return { valid: true, hint: "Authorized loopback target" };
  }

  const isIp = IPV4_REGEX.test(value);
  const isCidr = CIDR_V4_REGEX.test(value);

  if (!isIp && !isCidr) {
    return {
      valid: false,
      error: "Enter a valid IPv4 address (e.g., 127.0.0.1) or CIDR subnet (e.g., 192.168.56.0/24).",
    };
  }

  const [ipStr, prefixStr] = value.split("/");
  const octets = ipStr.split(".").map(Number);

  if (prefixStr !== undefined) {
    const prefix = Number(prefixStr);
    if (prefix < 24) {
      return {
        valid: false,
        error: "Subnet prefix /" + prefix + " exceeds typical lab host limits (use /24 or smaller).",
      };
    }
  }

  const isLoopback = octets[0] === 127;
  const isPrivate10 = octets[0] === 10;
  const isPrivate172 = octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31;
  const isPrivate192 = octets[0] === 192 && octets[1] === 168;

  if (!isLoopback && !isPrivate10 && !isPrivate172 && !isPrivate192) {
    return {
      valid: true,
      hint: "Non-RFC1918 IP: only allowed if explicitly listed in Settings > Allowed Lab Targets.",
    };
  }

  return {
    valid: true,
    hint: isLoopback ? "Authorized localhost loopback" : "Authorized private RFC1918 lab range",
  };
}

