package portregistry

import "testing"

func TestValidID(t *testing.T) {
	if !validID("harbor") {
		t.Fatal("expected harbor to be valid")
	}
	if validID("Harbor") || validID("-bad") || validID("a") {
		t.Fatal("expected invalid ids to be rejected")
	}
}
