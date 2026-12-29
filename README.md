# Tape
A small reel-to-reel music player, made for one person. Songs added from the phone stay on the phone.
Songs in `music/` show up by themselves.

Rules: every database, cache and saved setting starts with `tape-`. Only `tape-` caches are ever deleted
(the address wrabaa.github.io is shared with other apps). Needles and wave are animation, not the real sound:
routing the sound through Web Audio can break lock-screen playing on iPhone.
