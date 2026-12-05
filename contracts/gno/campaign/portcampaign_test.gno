package portcampaign

import (
	"strings"
	"testing"

	"gno.land/p/nt/ufmt/v0"
)

func expectAbort(t *testing.T, rlm realm, part string, fn func(realm)) {
	t.Helper()
	revived := revive(func() { fn(cross(rlm)) })
	if revived == nil {
		t.Fatalf("expected an abort containing %s", part)
	}
	got := ufmt.Sprintf("%v", revived)
	if !strings.Contains(got, part) {
		t.Fatalf("abort %q does not contain %q", got, part)
	}
}

func TestOwnerUpdatesCommitment(cur realm, t *testing.T) {
	owner := address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	testing.SetOriginCaller(owner)
	Create(cross(cur), "harbor", "0123456789abcdef")
	UpdateCommitment(cross(cur), "harbor", "fedcba9876543210")
	rendered := Render("harbor")
	if rendered == "Campaign not found.\n" {
		t.Fatal("campaign render missing")
	}
}

func TestShortCommitment(cur realm, t *testing.T) {
	testing.SetOriginCaller(address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"))
	expectAbort(t, cur, "too short", func(cur realm) {
		Create(cur, "short", "tiny")
	})
}

func TestStrangerCannotUpdate(cur realm, t *testing.T) {
	owner := address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	testing.SetOriginCaller(owner)
	Create(cross(cur), "locked", "0123456789abcdef")
	testing.SetOriginCaller(address("g1ffzxha57dh0qgv9ma5v393ur0zexfvp6lsjpae"))
	expectAbort(t, cur, "not the owner", func(cur realm) {
		UpdateCommitment(cur, "locked", "zzzzzzzzzzzzzzzz")
	})
}