# Player profiles

Open **Players**, choose a player and select **Edit profile**. An organizer can choose **Admin** to edit directly or **Admin · Issue invitation** to generate a private link. Share it directly with the player. A new invitation replaces any unused one and expires after 24 hours.

The player sets a password when first saving through the link. Redeeming a new invitation resets that password. Later edits require the player's password or the management password. Profile access never grants permission to change ratings or results.

Portraits and banners are public. The browser crops them centrally to 384 × 384 and 1440 × 320 pixels. PHP requires GD with JPEG support. It validates dimensions and re-encodes each image before storage. Include the entire `player_profiles` table in private database backups. It holds the images, password hashes and invitation digests.

## Statistics

- The selected period determines results, partnerships and personal records. Recent form always shows the last six appearances across seasons.
- Personal records require six appearances. A draw or defeat ends a winning streak. Biggest win uses goal difference, with the most recent game breaking ties.
- The matrix shows wins divided by games from the row player's perspective. Each pairing requires six games together or six on opposite sides, counted separately. Nemesis uses the lowest win rate against an opponent.
- Rank at each rating version is one plus the number of known higher ratings. Equal ratings share a rank. The rank chart measures rating position, independently of the win-rate leaderboard.
