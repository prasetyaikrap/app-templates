package gemini

const (
	// geminiSkipThoughtSignature tells Gemini to skip signature validation for a tool call the adapter has no
	// signature for. Google documents it as a last resort: it lowers the model's quality for that turn
	geminiSkipThoughtSignature = "skip_thought_signature_validator"
)
