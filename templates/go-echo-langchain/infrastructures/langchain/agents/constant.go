package agents

const (
	// defaultMaxIterations is how many model calls an agent run may make (each tool round is one) when the
	// agent sets none. Stops a model that keeps calling tools from looping forever
	defaultMaxIterations = 10
)
