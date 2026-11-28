// Gives the browser a short-lived signed URL for the ElevenLabs voice nurse.
// The API key never leaves the server.
export async function POST() {
  const key = process.env.ELEVENLABS_API_KEY;
  const agentId = process.env.ELEVENLABS_AGENT_ID;
  if (!key || !agentId) {
    return Response.json(
      { error: 'Voice nurse not set up. Add ELEVENLABS_API_KEY and ELEVENLABS_AGENT_ID (see scripts/create-voice-agent.mjs).' },
      { status: 501 },
    );
  }
  const res = await fetch(
    `https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(agentId)}`,
    { headers: { 'xi-api-key': key }, cache: 'no-store' },
  );
  if (!res.ok) {
    const detail = await res.text();
    console.error('[voice-agent] signed URL failed', res.status, detail.slice(0, 300));
    return Response.json({ error: `ElevenLabs refused the request (${res.status}). Check the API key, agent ID and credits.` }, { status: 502 });
  }
  const { signed_url } = (await res.json()) as { signed_url: string };
  return Response.json({ signedUrl: signed_url });
}
