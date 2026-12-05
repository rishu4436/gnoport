#!/bin/sh
sudo -n true && echo sudo_ok || echo sudo_needs_password
command -v psql || true
command -v docker || true
