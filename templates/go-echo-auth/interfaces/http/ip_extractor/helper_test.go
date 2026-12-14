package ip_extractor

import "testing"

func TestBuildIPExtractorRejectsBadEntries(t *testing.T) {
	for _, entry := range []string{"nope", "10.0.0.0/99", "300.1.1.1"} {
		if _, err := buildIPExtractor([]string{entry}); err == nil {
			t.Errorf("%q must be rejected", entry)
		}
	}
}
