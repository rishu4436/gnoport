package portregistry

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

func TestValidID(t *testing.T) {
	if !validID("harbor") {
		t.Fatal("expected harbor to be valid")
	}
	if validID("Harbor") || validID("-bad") || validID("a") {
		t.Fatal("expected invalid ids to be rejected")
	}
}

func TestOwnerAndManager(cur realm, t *testing.T) {
	owner := address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	manager := address("g1ffzxha57dh0qgv9ma5v393ur0zexfvp6lsjpae")
	testing.SetOriginCaller(owner)
	Create(cross(cur), "harbor", "meta-v1")
	if ProjectOwner("harbor") != owner {
		t.Fatal("owner was not the calling account")
	}
	AddManager(cross(cur), "harbor", manager)
	RegisterToken(cross(cur), "harbor", "gno.land/r/gnoswap/gns")
	testing.SetOriginCaller(manager)
	SetMetadata(cross(cur), "harbor", "meta-v2")
	rendered := Render("harbor")
	if rendered == "Project not found.\n" {
		t.Fatal("project render missing")
	}
}

func TestStrangerCannotEdit(cur realm, t *testing.T) {
	owner := address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	stranger := address("g1ffzxha57dh0qgv9ma5v393ur0zexfvp6lsjpae")
	testing.SetOriginCaller(owner)
	Create(cross(cur), "locked", "meta-v1")
	testing.SetOriginCaller(stranger)
	expectAbort(t, cur, "not allowed", func(cur realm) {
		SetMetadata(cur, "locked", "stolen")
	})
}

func TestStrangerCannotAddManager(cur realm, t *testing.T) {
	owner := address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	stranger := address("g1ffzxha57dh0qgv9ma5v393ur0zexfvp6lsjpae")
	testing.SetOriginCaller(owner)
	Create(cross(cur), "owners-only", "meta-v1")
	testing.SetOriginCaller(stranger)
	expectAbort(t, cur, "not allowed", func(cur realm) {
		AddManager(cur, "owners-only", stranger)
	})
}

func TestRejectsBadTokenPath(cur realm, t *testing.T) {
	owner := address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	testing.SetOriginCaller(owner)
	Create(cross(cur), "tokens", "meta-v1")
	expectAbort(t, cur, "realm", func(cur realm) {
		RegisterToken(cur, "tokens", "gno.land/p/demo/not-a-realm")
	})
}

func TestCallingRealmIsRecorded(cur realm, t *testing.T) {
	user := address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	testing.SetOriginCaller(user)
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/demo/foo"))
	Create(cross(cur), "realm-made", "meta-v1")
	if ProjectOwner("realm-made") == user {
		t.Fatal("origin user was stored instead of the calling realm")
	}
}
