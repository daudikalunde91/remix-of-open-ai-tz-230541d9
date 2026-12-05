export function accountName(profile: { full_name?: string | null; username?: string | null } | null, metadata: Record<string, unknown>): string | null {
  for (const value of [profile?.full_name, metadata['full_name'], metadata['name'], profile?.username]) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

// Only replace explicit single-valued facts; interests and free-form memories accumulate.
export function memoryTopic(content: string): string | null {
  const rules: [string, RegExp][] = [
    ['name', /^User(?:'s name is| prefers to be called) /i],
    ['location', /^User lives in /i],
    ['work', /^User (?:works as|is a) /i],
    ['study', /^User studies /i],
  ];
  for (const [topic, pattern] of rules) if (pattern.test(content)) return topic;
  const favorite = content.match(/^User's favorite (.+?) is /i);
  return favorite?.[1] ? `favorite:${favorite[1].toLowerCase()}` : null;
}

export function replacementMemory<T extends { id: string; content: string }>(memories: T[], content: string): T | undefined {
  const topic = memoryTopic(content);
  return topic ? memories.find((m) => memoryTopic(m.content) === topic) : undefined;
}
