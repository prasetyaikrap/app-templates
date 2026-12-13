package anthropic

const (
	// defaultMaxTokens / defaultStreamingMaxTokens are Claude's output limits when the caller sets none.
	// Generous, so answers are not cut off mid-thought; streaming allows more since it has no HTTP timeout risk
	defaultMaxTokens          = 16000
	defaultStreamingMaxTokens = 64000
)

var (
	// serverSideFallbackModels are Claude model ID prefixes that accept server-side refusal fallbacks
	serverSideFallbackModels = []string{"claude-fable-5-1", "claude-opus-5", "claude-sonnet-5-5"}
)
