/* The rewards of each event, most wanted first, with what they are good for. Written by dev/make-event-rewards.py from the
   server's reward data (data/sources): do not edit it here. id = the item's page; href = a reward that is no item. */
(function () {
"use strict";
var REWARDS = {
 "diva": {"worth": "Worth joining even for a few quests: 100 points already pay 15,300 GCP and 500 points 26,500. A big effort pays too: 102,000 GCP in all by 14,000 points.", "lists": [
  {"title": "Your own rewards", "source": "/source.html?id=diva-list-1", "rows": [
   {"name": "GCP", "href": "/currencies.html#gcp", "how": "15,300 by 100 points, 50,200 by 5,000, 102,000 by 14,000", "use": "Money for the Diva shops: Prayer Pebbles, Prayer Stones and Song Skills."},
   {"name": "Diva coins", "href": "/currencies.html#diva-coins", "how": "10 in all, from 700 to 6,700 points", "use": "Money for the coin shop in week 3. They stay with you for later events."},
   {"name": "Reward songs", "href": "/diva-defense-guide.html#week-2", "how": "8 songs, from 300 to 14,000 points", "use": "Listen to one in week 2: your gems work for 60 minutes."},
   {"id": 14063, "name": "Legendary Rasta Tkt", "how": "11 in all below G Rank, 6 in G Rank, from 500 to 9,000 points", "use": "Take one on a quest to bring your contracted Legendary Rasta along. Solo play only."},
   {"id": 13021, "name": "Ranze L Tkt", "how": "1 at 1 point", "use": "Recipe for the lance Lanze Azul Ⅰ."},
   {"id": 1472, "name": "30k Cheque", "how": "Below G Rank: 5 each at 10, 30, 150 and 250 points", "use": "Money: 5 of them sell for 250,000z."},
   {"id": 7976, "name": "50k Gz Cheque", "how": "G Rank: 5 each at 10, 30, 150 and 250 points", "use": "Money: 5 of them sell for 250,000z."},
   {"id": 13974, "name": "Katante Mat", "how": "G Rank: 1 at 500 points", "use": "For Katante Z armour, 1 for each piece."},
   {"id": 14299, "name": "Ricante Mat", "how": "G Rank: 1 at 750 points", "use": "For Rikante Z armour, 1 for each piece."},
   {"id": 14537, "name": "Melente Mat", "how": "G Rank: 1 at 1,000 points", "use": "For 10 armour pieces, 1 each, such as Merente Z Helm."},
   {"id": 14758, "name": "Utante Mat", "how": "G Rank: 1 at 1,250 points", "use": "For 10 armour pieces, 1 each, such as Utante Z Helm."},
   {"id": 14854, "name": "Furante Mat", "how": "G Rank: 1 at 1,500 points", "use": "For 10 armour pieces, 1 each, such as Furante Z Helm."},
   {"id": 11440, "name": "Pallone Trsr", "how": "15 at 11,300 points", "use": "Trade 3 for 3 Kind Hearts, Reisei Petals or other items: Series Quests, Pallone tab."},
   {"id": 10187, "name": "Golden Pawstamp", "how": "1 at 10,000 points", "use": "1 is one draw from the Golden Pawstamp Box: materials for Felyne accessories."},
   {"id": 10188, "name": "Silver Pawstamp", "how": "1 at 6,300 points", "use": "1 is one draw from the Silver Pawstamp Box: materials for Felyne accessories."},
   {"id": 10189, "name": "Bronze Pawstamp", "how": "1 at 5,500 points", "use": "1 is one draw from the Bronze Pawstamp Box: materials for Felyne accessories."},
   {"name": "5 GW Lottery Tickets and 5 Trial Coin G", "href": "/currencies.html#event-tickets", "how": "If you earned any points, an hour after week 3 starts", "use": "Tickets are draws at the Gacha Cat's Event Ticket Box. Claim the gift within 28 days."}
  ]},
  {"title": "For your Partnya", "source": "/source.html?id=diva-list-1", "rows": [
   {"id": 10192, "name": "Green Neko Jewel", "how": "5 at 400 points", "use": "For Partnya decorations, made at the Smithy."},
   {"id": 10193, "name": "Yellow Neko Jewel", "how": "5 at 600 points", "use": "For Partnya decorations, made at the Smithy."},
   {"id": 10194, "name": "Purple Neko Jewel", "how": "5 at 1,300 points", "use": "For Partnya decorations, made at the Smithy."},
   {"id": 10195, "name": "White Neko Jewel", "how": "5 at 2,000 points", "use": "For Partnya decorations, made at the Smithy."},
   {"id": 10196, "name": "Black Neko Jewel", "how": "5 at 2,500 points", "use": "For Partnya decorations, made at the Smithy."},
   {"id": 10197, "name": "Tea Neko Jewel", "how": "5 at 3,500 points", "use": "For Partnya decorations, made at the Smithy."},
   {"id": 10198, "name": "Ash Neko Jewel", "how": "5 at 3,600 points", "use": "For Partnya decorations, made at the Smithy."},
   {"id": 10199, "name": "Orange Neko Jewel", "how": "5 at 4,100 points", "use": "For Partnya decorations, made at the Smithy."},
   {"id": 10730, "name": "Sakura Neko Jwl", "how": "5 at 4,600 points", "use": "For Partnya decorations, made at the Smithy."},
   {"id": 10731, "name": "Water Neko Jwl", "how": "5 at 4,900 points", "use": "For Partnya decorations, made at the Smithy."},
   {"id": 10732, "name": "Blood Neko Jwl", "how": "5 at 5,300 points", "use": "For Partnya decorations, made at the Smithy."},
   {"id": 9722, "name": "Guigui Dumbell", "how": "1 at 100 points", "use": "Give it to your Partnya: trains its attack."},
   {"id": 9723, "name": "Pospos Gloves", "how": "1 at 100 points", "use": "Give it to your Partnya: trains its guts."},
   {"id": 9724, "name": "Bunbun Stick", "how": "1 at 100 points", "use": "Give it to your Partnya: trains its reflexes."},
   {"id": 9725, "name": "Kunkun Aroma", "how": "1 at 300 points", "use": "Give it to your Partnya: trains its luck."},
   {"id": 9726, "name": "Suyasuya Pillow", "how": "1 at 300 points", "use": "Give it to your Partnya: trains its health."},
   {"id": 9727, "name": "Beyond Belt", "how": "1 at 300 points", "use": "Give it to your Partnya: trains its defense."},
   {"id": 9702, "name": "Mellow Felvine", "how": "1 at 900 points", "use": "Give it to your Partnya: it will be in high spirits."}
  ]},
  {"title": "What your GCP buys", "note": "Only the best known ones. The shop has 133 items: the link below opens the whole list.", "source": "/source.html?id=gcp-item-shop", "rows": [
   {"id": 13972, "name": "Prayer Pebbles", "how": "1 for 1,000 GCP", "use": "Trade 10 for one Prayer Gem (Series Quests, Diva tab): it starts an Enrapture weapon."},
   {"name": "Prayer Stones", "href": "/source.html?id=gcp-item-shop", "how": "1 for 200,000 GCP, one of each kind", "use": "Each makes Prayer Weapons, the ones that get strong in week 2."},
   {"id": 8176, "name": "Prayer Leaves", "how": "1 for 1,000 GCP", "use": "For 10 armour pieces, 1 each, such as Iriku Helm."},
   {"id": 8177, "name": "Prayer Branch", "how": "1 for 1,000 GCP", "use": "For 20 armour pieces, 1 each, such as Iriku G Helm."},
   {"id": 8178, "name": "Prayer Seed", "how": "1 for 1,000 GCP", "use": "For 20 armour pieces, 1 each, such as Iriku GF Helm."},
   {"id": 9344, "name": "Prayer Tree Ore", "how": "1 for 1,000 GCP", "use": "For the weapon Torag Isam."}
  ]},
  {"title": "Diva coin shop", "source": "/source.html?id=diva-coin-shop", "rows": [
   {"id": 14063, "name": "Legendary Rasta Tkt", "how": "1 for 1 Diva coin", "use": "Take one on a quest to bring your contracted Legendary Rasta along. Solo play only."},
   {"id": 11440, "name": "Pallone Trsr", "how": "15 for 2 Diva coins", "use": "Trade 3 for 3 Kind Hearts, Reisei Petals or other items: Series Quests, Pallone tab."},
   {"id": 10187, "name": "Golden Pawstamp", "how": "1 for 1 Diva coin", "use": "1 is one draw from the Golden Pawstamp Box: materials for Felyne accessories."},
   {"id": 10188, "name": "Silver Pawstamp", "how": "1 for 1 Diva coin", "use": "1 is one draw from the Silver Pawstamp Box: materials for Felyne accessories."},
   {"id": 10189, "name": "Bronze Pawstamp", "how": "1 for 1 Diva coin", "use": "1 is one draw from the Bronze Pawstamp Box: materials for Felyne accessories."},
   {"id": 9709, "name": "Cat Eye Ore [Red]", "how": "1 for 2 Diva coins", "use": "For skill cuffs: 1 of it and 3 Strong Attack SA3 make the cuff Strong Attack SA6."},
   {"id": 9710, "name": "Cat Eye Ore [Blue]", "how": "1 for 2 Diva coins", "use": "For skill cuffs: 1 of it and 3 Strong Attack SA3 make the cuff Strong Attack SA4."},
   {"id": 2209, "name": "Elder Dragon Jewel", "how": "1 for 2 Diva coins", "use": "For 55 weapons, 1 each, such as Krungs Sarissa."},
   {"id": 2208, "name": "Elder Dragon Fang", "how": "1 for 1 Diva coin", "use": "For 59 weapons, such as Gaia Gogo."},
   {"id": 4399, "name": "Ancient Drgn Bone", "how": "1 for 1 Diva coin", "use": "For 47 weapons, 1 each, such as Black Wolf Dread Spear."},
   {"id": 1472, "name": "30k Cheque", "how": "5 for 1 Diva coin", "use": "Money: 5 of them sell for 250,000z."},
   {"id": 1026, "name": "Guild Ticket", "how": "20 for 1 Diva coin", "use": "For 430 armour pieces and 51 weapons, such as Comrade L Helm・Red."}
  ]},
  {"title": "Guild rewards", "note": "1 step is 100 points your guild's members earned together. 100 steps is everything.", "source": "/source.html?id=diva-list-2", "rows": [
   {"name": "GCP", "href": "/currencies.html#gcp", "how": "1,000 at step 13, 2,000 at 17, 3,000 at 26 and 50,000 at 100", "use": "Money for the Diva shops."},
   {"id": 11387, "name": "Cats Eye Gem \"Green\"", "how": "1 at step 52", "use": "For skill cuffs: 1 of it and 3 Strong Attack SA3 make the cuff Strong Attack SA8."},
   {"id": 9709, "name": "Cat Eye Ore [Red]", "how": "1 at step 48", "use": "For skill cuffs: 1 of it and 3 Strong Attack SA3 make the cuff Strong Attack SA6."},
   {"id": 9710, "name": "Cat Eye Ore [Blue]", "how": "1 at step 44", "use": "For skill cuffs: 1 of it and 3 Strong Attack SA3 make the cuff Strong Attack SA4."},
   {"id": 1026, "name": "Guild Ticket", "how": "505 in all, from step 2 to 85", "use": "For 430 armour pieces and 51 weapons, such as Comrade L Helm・Red."},
   {"id": 7456, "name": "C.Base G・Narcissus", "how": "3 each at step 5 and 50", "use": "Cuff base for Poogie outfit skill cuffs."},
   {"id": 7457, "name": "C.Base G・Daffodil", "how": "3 each at step 8 and 55", "use": "Cuff base for Poogie outfit skill cuffs."},
   {"id": 7458, "name": "C.Base G・Decumaria", "how": "3 each at step 20 and 70", "use": "Cuff base for Poogie outfit skill cuffs."},
   {"id": 7462, "name": "C.Base G・Bamboo", "how": "3 each at step 32 and 90", "use": "Cuff base for Poogie outfit skill cuffs."},
   {"id": 7463, "name": "C.Base G・Physalis", "how": "3 each at step 24 and 75", "use": "Cuff base for Poogie outfit skill cuffs."},
   {"id": 7464, "name": "C.Base G・Aubergine", "how": "3 each at step 35 and 95", "use": "Cuff base for Poogie outfit skill cuffs."},
   {"id": 13692, "name": "Taiko Olive", "how": "36 in all, from step 15 to 46", "use": "Ingredient for your guild's clan dishes."},
   {"id": 13693, "name": "Gutsy Meat", "how": "36 in all, from step 15 to 46", "use": "Ingredient for your guild's clan dishes."},
   {"id": 8945, "name": "Monochrome Shroom", "how": "10 at step 60 and 15 at step 80", "use": "Ingredient for your guild's clan dishes."},
   {"id": 8940, "name": "Miracle Herb", "how": "5 at step 12", "use": "Ingredient for your guild's clan dishes."},
   {"id": 8941, "name": "Rainbow Mint", "how": "5 at step 12", "use": "Ingredient for your guild's clan dishes."},
   {"id": 8943, "name": "Bright Grain", "how": "5 at step 12", "use": "Ingredient for your guild's clan dishes."},
   {"id": 8946, "name": "Iron Cannon Fish", "how": "5 at step 12", "use": "Ingredient for your guild's clan dishes."}
  ]},
  {"title": "Guild ranking rewards", "source": "/source.html?id=diva-list-3", "rows": [
   {"id": 17, "name": "Might Pill", "how": "1 to 50, by your guild's place", "use": "True attack +25 for 21 seconds."},
   {"id": 16, "name": "Mega Demondrug", "how": "1 to 50, by your guild's place", "use": "True attack +5 until you faint or the quest ends."},
   {"id": 15, "name": "Demondrug", "how": "5 to 50, by your guild's place", "use": "True attack +3 until you faint or the quest ends."},
   {"id": 18, "name": "Armorskin", "how": "6 to 50, by your guild's place", "use": "Defence +6 until you faint or the quest ends."},
   {"id": 14, "name": "Mega Dash Juice", "how": "5 to 200, by your guild's place", "use": "Max stamina +50 (up to 150). Stamina does not drop for 6 minutes."}
  ]}
 ]},
 "campaigns": {"worth": "No effort at all: free packs, only a visit to the tent.", "lists": [
  {"title": "Christmas Present 2026", "source": "/source.html?id=campaign-1225", "campaign": 1225, "rows": [
   {"id": 13975, "name": "Santa D Tkt", "how": "x5", "use": "Unlocks the look of 5 armour pieces, 1 each, such as Santa D Head."},
   {"id": 13976, "name": "Anteka D Tkt", "how": "x5", "use": "Unlocks the look of 5 armour pieces, 1 each, such as Anteka D Head."},
   {"id": 1044, "name": "Christmas Card", "how": "x15", "use": "For the weapon Merry Lance."},
   {"id": 2070, "name": "Old Frost Branch", "how": "x10", "use": "For the weapon Anteka's Wald."},
   {"id": 3309, "name": "Christmas Song", "how": "x20", "use": "For 2 armour pieces, 10 each, such as Santa Vest."},
   {"id": 3310, "name": "Large Socks", "how": "x20", "use": "For 2 armour pieces, 10 each, such as Santa Feet."},
   {"id": 6055, "name": "Christmas Gifts", "how": "x20", "use": "For 2 armour pieces, 10 each, such as Santa Arms."}
  ]},
  {"title": "Ticket Gifts", "note": "One of each, once per character.", "source": "/source.html?id=campaign-1003", "campaign": 1003, "rows": [
   {"id": 9796, "name": "Special Secret Tkt", "how": "x1", "use": "For 140 armour pieces, 1 each, such as White Ran・Kensei Helm."},
   {"id": 12990, "name": "BOF Tkt", "how": "x1", "use": "For 400 armour pieces, 2 each, such as Ryu FZ Head・Red."},
   {"id": 12135, "name": "EVA Tkt", "how": "x1", "use": "For 200 armour pieces, 2 each, such as Plug FZ Head:01."},
   {"id": 12522, "name": "EVA Tkt Ⅱ", "how": "x1", "use": "For 200 armour pieces, 2 each, such as Plug FZ Head:06."},
   {"id": 2037, "name": "Core Fragment", "how": "x1", "use": "For 25 armour pieces, such as Duo Helm."},
   {"id": 3997, "name": "Famitsu Tkt", "how": "x1", "use": "For 69 weapons and 32 armour pieces, such as Prison Binding Mace."},
   {"id": 10810, "name": "Bendi Tkt", "how": "x1", "use": "For 50 armour pieces, 2 each, such as Bendi FZ Helm."},
   {"id": 11436, "name": "Bronte Tkt", "how": "x1", "use": "For 50 armour pieces, 2 each, such as Bronte FZ Head."},
   {"id": 11437, "name": "Solene Tkt", "how": "x1", "use": "For 50 armour pieces, 2 each, such as Solene FZ Head."},
   {"id": 11804, "name": "Cilty Tkt", "how": "x1", "use": "For 50 armour pieces, 2 each, such as Shiruti FZ Head."},
   {"id": 12136, "name": "Toist Tkt", "how": "x1", "use": "For 50 armour pieces, 2 each, such as Toist FZ Head."},
   {"id": 12873, "name": "Salta Tkt", "how": "x1", "use": "For 50 armour pieces, 2 each, such as Salta FZ Head."},
   {"id": 13027, "name": "Sailor Tkt", "how": "x1", "use": "For 36 armour pieces, 3 each, such as Sailor GF Hood."},
   {"id": 13028, "name": "Souffle Tkt", "how": "x1", "use": "For 50 armour pieces, 2 each, such as Souffle FZ Head."},
   {"id": 13191, "name": "Teryo Tkt", "how": "x1", "use": "For 50 armour pieces, 2 each, such as Teryo FZ Head."},
   {"id": 13452, "name": "Ruruta Tkt", "how": "x1", "use": "For 50 armour pieces, 2 each, such as Ruruta FZ Head."},
   {"id": 13793, "name": "MHF-Z Kit", "how": "x1", "use": "For 40 armour pieces, 1 each, such as Evol Head・White."}
  ]},
  {"title": "New & Returning Hunter Pack", "note": "Once per character.", "source": "/source.html?id=campaign-1001", "campaign": 1001, "rows": [
   {"id": 1662, "name": "Goushu Ticket", "how": "x3", "use": "Opens the tough Goushu quests, or 10 GCP each."},
   {"id": 13190, "name": "Guild Point Tkt", "how": "x3", "use": "Trade it for guild contribution at the General Shop, or 10 GCP each."},
   {"id": 7183, "name": "Sigil Mat Ticket", "how": "x2", "use": "Counts as sigil material when you trade in a sigil."},
   {"id": 11167, "name": "Sky Corridor Medal", "how": "x3", "use": "Money for the Guild Medal Exchange: it buys 54 different items."},
   {"id": 28, "name": "Ancient Potion", "how": "x2", "use": "Max stamina +150 (up to 150). Max health +150 (up to 150)."},
   {"id": 27, "name": "Max Potion", "how": "x3", "use": "Max health +150 (up to 150). Restores 150 health."},
   {"id": 34, "name": "Lifepowder", "how": "x5", "use": "Restores 50 health."},
   {"id": 16, "name": "Mega Demondrug", "how": "x5", "use": "True attack +5 until you faint or the quest ends."},
   {"id": 19, "name": "Mega Armorskin", "how": "x5", "use": "Defence +10 until you faint or the quest ends."},
   {"id": 30, "name": "Energy Drink", "how": "x5", "use": "Max stamina +25 (up to 150)."},
   {"id": 10, "name": "Mega Nutrients", "how": "x5", "use": "Max health +20 (up to 150)."},
   {"id": 8, "name": "Mega Potion", "how": "x10", "use": "Restores 50 health."}
  ]},
  {"title": "Weekly Supply Drop", "note": "Every week.", "source": "/source.html?id=campaign-1002", "campaign": 1002, "rows": [
   {"id": 1662, "name": "Goushu Ticket", "how": "x1", "use": "Opens the tough Goushu quests, or 10 GCP each."},
   {"id": 13190, "name": "Guild Point Tkt", "how": "x1", "use": "Trade it for guild contribution at the General Shop, or 10 GCP each."},
   {"id": 11167, "name": "Sky Corridor Medal", "how": "x1", "use": "Money for the Guild Medal Exchange: it buys 54 different items."},
   {"id": 27, "name": "Max Potion", "how": "x1", "use": "Max health +150 (up to 150). Restores 150 health."},
   {"id": 34, "name": "Lifepowder", "how": "x2", "use": "Restores 50 health."},
   {"id": 16, "name": "Mega Demondrug", "how": "x2", "use": "True attack +5 until you faint or the quest ends."},
   {"id": 19, "name": "Mega Armorskin", "how": "x2", "use": "Defence +10 until you faint or the quest ends."},
   {"id": 30, "name": "Energy Drink", "how": "x3", "use": "Max stamina +25 (up to 150)."},
   {"id": 8, "name": "Mega Potion", "how": "x5", "use": "Restores 50 health."}
  ]}
 ]},
 "speedrun_cup": {"worth": "Fine to do casually: one clear is enough for the prize everyone gets. Only the top 10 get more.", "lists": [
  {"title": "Prizes", "source": "/source.html?id=speedrun-cup", "rows": [
   {"id": 4371, "name": "Champion Tkt", "how": "1 for first place", "use": "Makes the hammer Victor Hammer."},
   {"id": 696, "name": "Competition Ticket", "how": "1 for everyone with a clear, 2 more for the top 10", "use": "Give 5 from your item pouch to the Veggie Elder: a random item back, from a Lifepowder or an Ancient Potion to a Silver Egg or a Gold Egg."},
   {"id": 2538, "name": "Cuff Base・White", "how": "2 for everyone with a clear", "use": "For Poogie outfit skill cuffs, 10 to 30 for a cuff."},
   {"id": 3653, "name": "Wht Half-Tkt", "how": "3 for everyone with a clear", "use": "Pays for the ticket quest White Half Ticket Exchange HR1."},
   {"name": "5 GW Lottery Tickets and 5 Trial Coin G", "href": "/currencies.html#event-tickets", "how": "If you have a clear, an hour after the cup closes", "use": "Tickets are draws at the Gacha Cat's Event Ticket Box. Claim the gift within 28 days."}
  ]}
 ]},
 "vs_bracket": {"worth": "Fine to do casually: one clear is enough for the prize everyone gets. Each round you win can add more.", "lists": [
  {"title": "Prizes", "source": "/source.html?id=vs-bracket", "rows": [
   {"id": 4371, "name": "Champion Tkt", "how": "1 for each finalist, 1 more for the champion", "use": "Makes the hammer Victor Hammer."},
   {"id": 696, "name": "Competition Ticket", "how": "1 for everyone with a clear, 2 more for the semi-finals or better", "use": "Give 5 from your item pouch to the Veggie Elder: a random item back, from a Lifepowder or an Ancient Potion to a Silver Egg or a Gold Egg."},
   {"id": 2538, "name": "Cuff Base・White", "how": "2 for the quarter-finals or better", "use": "For Poogie outfit skill cuffs, 10 to 30 for a cuff."},
   {"id": 3653, "name": "Wht Half-Tkt", "how": "3 for everyone with a clear", "use": "Pays for the ticket quest White Half Ticket Exchange HR1."},
   {"name": "5 GW Lottery Tickets and 5 Trial Coin G", "href": "/currencies.html#event-tickets", "how": "If you signed up, an hour after the bracket ends", "use": "Tickets are draws at the Gacha Cat's Event Ticket Box. Claim the gift within 28 days."}
  ]}
 ]},
 "festival": {"worth": "Fine to do casually: 1,000 souls unlock every prize of your own, and your guild's prizes need 5,000 together.", "lists": [
  {"title": "Your own prizes", "note": "Souls are not spent: your total unlocks each prize.", "source": "/source.html?id=festa-personal", "rows": [
   {"id": 1520, "name": "Festi Ticket", "how": "5 at 50, 10 at 300 and 15 at 650 souls (tiers 1 and 2)", "use": "For 114 weapons, 10 each, such as Kurtzschwer Zacke."},
   {"id": 7011, "name": "Festival Gem", "how": "5 at 50, 10 at 300 and 15 at 650 souls (tier 3)", "use": "For 316 armour pieces, 2 each, such as Roses GX Helm."},
   {"id": 11284, "name": "Ceremony Lyrics", "how": "5 at 25 souls", "use": "For 60 armour pieces and 39 weapons, such as Nympha GX Helm."},
   {"id": 11383, "name": "Power Ritual・Dark", "how": "3 at 1,000 souls", "use": "Trade 1 for 6 50k Gz Cheque: Series Quests, Item exchange tab, GR 1 and up."},
   {"id": 11382, "name": "Power Ritual・Blue", "how": "3 at 500 souls", "use": "Trade 1 for 2 50k Gz Cheque: Series Quests, Item exchange tab, GR 1 and up."},
   {"id": 11381, "name": "Power Ritual・Red", "how": "3 at 150 souls", "use": "Trade 1 for 1 50k Gz Cheque: Series Quests, Item exchange tab, GR 1 and up."},
   {"id": 11385, "name": "Purity Ritual・Blue", "how": "3 at 800 souls", "use": "Trade 1 for 2 50k Gz Cheque: Series Quests, Item exchange tab, GR 1 and up."},
   {"id": 11384, "name": "Purity Ritual・Red", "how": "3 at 400 souls", "use": "Trade 1 for 1 50k Gz Cheque: Series Quests, Item exchange tab, GR 1 and up."},
   {"id": 7470, "name": "80 Soul Gem", "how": "5 at 250 souls (tiers 1 and 2)", "use": "Carry one in a quest during the festival: extra souls when you clear it."},
   {"id": 7469, "name": "40 Soul Gem", "how": "5 at 100 souls (tiers 1 and 2)", "use": "Carry one in a quest during the festival: extra souls when you clear it."},
   {"id": 7468, "name": "20 Soul Gem", "how": "5 at 1 soul (tiers 1 and 2)", "use": "Carry one in a quest during the festival: extra souls when you clear it."},
   {"id": 7467, "name": "80 Soul Gem G", "how": "5 at 250 souls (tier 3)", "use": "Carry one in a quest during the festival: extra souls when you clear it."},
   {"id": 7466, "name": "40 Soul Gem G", "how": "5 at 100 souls (tier 3)", "use": "Carry one in a quest during the festival: extra souls when you clear it."},
   {"id": 7465, "name": "20 Soul Gem G", "how": "5 at 1 soul (tier 3)", "use": "Carry one in a quest during the festival: extra souls when you clear it."},
   {"name": "5 GW Lottery Tickets and 5 Trial Coin G", "href": "/currencies.html#event-tickets", "how": "If you handed in souls, an hour after the prizes open", "use": "Tickets are draws at the Gacha Cat's Event Ticket Box. Claim the gift within 28 days."}
  ]},
  {"title": "Guild prizes", "note": "Your guild's souls together.", "source": "/source.html?id=festa-guild", "rows": [
   {"id": 1520, "name": "Festi Ticket", "how": "5 at 100, 10 at 1,000 and 20 at 3,000 souls (tiers 1 and 2)", "use": "For 114 weapons, 10 each, such as Kurtzschwer Zacke."},
   {"id": 7011, "name": "Festival Gem", "how": "5 at 100, 10 at 1,000 and 20 at 3,000 souls (tier 3)", "use": "For 316 armour pieces, 2 each, such as Roses GX Helm."},
   {"id": 11284, "name": "Ceremony Lyrics", "how": "10 at 500 souls", "use": "For 60 armour pieces and 39 weapons, such as Nympha GX Helm."},
   {"id": 11385, "name": "Purity Ritual・Blue", "how": "5 at 5,000 souls", "use": "Trade 1 for 2 50k Gz Cheque: Series Quests, Item exchange tab, GR 1 and up."},
   {"id": 11382, "name": "Power Ritual・Blue", "how": "3 at 2,000 souls", "use": "Trade 1 for 2 50k Gz Cheque: Series Quests, Item exchange tab, GR 1 and up."},
   {"id": 10207, "name": "Navy Blue N.Jewel", "how": "5 at 1,500 souls", "use": "For Partnya decorations, made at the Smithy."},
   {"id": 10201, "name": "Redrust Neko Jewel", "how": "5 at 250 souls", "use": "For Partnya decorations, made at the Smithy."}
  ]}
 ]},
 "pallone": {"worth": "Fine to do casually for the items everyone can earn. The pawstamps and sigil tickets need a place in the top 100, or a guild in the top 10.", "lists": [
  {"title": "For everyone who plays", "rows": [
   {"id": 1662, "name": "Goushu Ticket", "how": "2 for clearing 10 routes", "use": "Opens the tough Goushu quests, or 10 GCP each."},
   {"id": 16, "name": "Mega Demondrug", "how": "2 for clearing 3 routes", "use": "True attack +5 until you faint or the quest ends."},
   {"id": 27, "name": "Max Potion", "how": "3 for clearing one stage", "use": "Max health +150 (up to 150). Restores 150 health."}
  ]},
  {"title": "Personal ranking", "rows": [
   {"id": 8889, "name": "Premium Sigil Tkt", "how": "2 for 1st place, 1 for places 2 to 3", "use": "Goes into 6 sigil recipes (Master Felyne at the Smithy)."},
   {"id": 7282, "name": "Sigil Catalyst", "how": "1 for places 4 to 10", "use": "Takes a sigil off a weapon: 1 each time."},
   {"id": 7183, "name": "Sigil Mat Ticket", "how": "3 for places 11 to 30, 1 for places 31 to 100", "use": "Counts as sigil material when you trade in a sigil."},
   {"id": 10187, "name": "Golden Pawstamp", "how": "3 for 1st place, 2 for places 2 to 3", "use": "1 is one draw from the Golden Pawstamp Box: materials for Felyne accessories."},
   {"id": 10188, "name": "Silver Pawstamp", "how": "3 for places 4 to 10, 1 for places 11 to 30", "use": "1 is one draw from the Silver Pawstamp Box: materials for Felyne accessories."},
   {"id": 10189, "name": "Bronze Pawstamp", "how": "2 for places 31 to 100", "use": "1 is one draw from the Bronze Pawstamp Box: materials for Felyne accessories."}
  ]},
  {"title": "Guild ranking", "rows": [
   {"id": 10187, "name": "Golden Pawstamp", "how": "2 for 1st place", "use": "1 is one draw from the Golden Pawstamp Box: materials for Felyne accessories."},
   {"id": 10188, "name": "Silver Pawstamp", "how": "2 for places 2 to 3", "use": "1 is one draw from the Silver Pawstamp Box: materials for Felyne accessories."},
   {"id": 10189, "name": "Bronze Pawstamp", "how": "2 for places 4 to 10", "use": "1 is one draw from the Bronze Pawstamp Box: materials for Felyne accessories."},
   {"id": 7183, "name": "Sigil Mat Ticket", "how": "2 for 1st place, 1 for places 2 to 3", "use": "Counts as sigil material when you trade in a sigil."}
  ]}
 ]},
 "raviente": {"worth": "Come for the hunt, not for the gems: a claim pays up to 90 or 450 of them, and one top Raviente weapon takes about 17,500 Secret and 497,200 Divine Power Gems from start to end.", "lists": [
  {"title": "Reward claim", "source": "/source.html?id=raviente", "rows": [
   {"id": 12306, "name": "Divine Power Gem", "how": "2 to 450 by your points, from the G Rank hunts", "use": "Turn it into Gg points at the Smithy, which level up Raviente weapons of the G line."},
   {"id": 2158, "name": "Secret Power Gem", "how": "2 to 90 by your points, from the HR hunts", "use": "Turn it into g points at the Smithy, which level up Raviente weapons."}
  ]}
 ]},
 "sky_corridor": {"worth": "Fine to do casually: your first floor and your first clear already pay 10 medals each.", "lists": [
  {"title": "Present box", "note": "Once per hunter.", "source": "/source.html?id=sky-present-box", "rows": [
   {"id": 11163, "name": "Ancient Gold Shard", "how": "20 in all, for floors climbed, clears and town districts", "use": "Used to make Sky Corridor Sigils at the Tower Felyne."},
   {"id": 11167, "name": "Sky Corridor Medal", "how": "195 in all, for floors climbed, clears and town districts", "use": "Money for the Guild Medal Exchange: it buys 54 different items."}
  ]}
 ]}
};
if (typeof module !== "undefined" && module.exports) module.exports = REWARDS;
else window.HvEventRewards = REWARDS;
})();
