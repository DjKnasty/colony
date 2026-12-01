## Resolves Supabase URL + anon key without hardcoding secrets.
## Priority: env vars > user://supabase.cfg > res://config/supabase.cfg (gitignored).
class_name SupabaseConfig
extends RefCounted

const PATHS := ["user://supabase.cfg", "res://config/supabase.cfg"]

var url: String = ""
var anon_key: String = ""

static func load_config() -> SupabaseConfig:
	var c := SupabaseConfig.new()
	c.url = OS.get_environment("SUPABASE_URL")
	c.anon_key = OS.get_environment("SUPABASE_ANON_KEY")
	if c.is_valid():
		return c
	for p in PATHS:
		var cf := ConfigFile.new()
		if cf.load(p) == OK:
			c.url = str(cf.get_value("supabase", "url", ""))
			c.anon_key = str(cf.get_value("supabase", "anon_key", ""))
			if c.is_valid():
				break
	c.url = c.url.trim_suffix("/")
	return c

func is_valid() -> bool:
	return url.begins_with("http") and anon_key != "" and not anon_key.begins_with("YOUR-")
