"""The one table of today's places: rooms, places, people, their pictures and which item source is whose.

dev/make-places.py writes the Mezeporta pages, the pictures in the other guides and data/places.json (js/source.js) from it.
A place: P(id, title, (x, z) in the game's own map, text, pic=, who=, how=, job=).
  id     also the anchor on the room's page, and the picture's name (pic=None: no picture of its own; pic="other": that one)
  who    AREA-KIND of the portrait (assets/guide/places/people/), None: nobody stands there
  how    one line how to get there, for the item sources ({room}'s own way in follows by itself)
  job    a few words under the name where the text is too long (the plan's label on other pages needs none)
Coordinates and names: the client's own area and NPC tables (hvmhfz_re tools/scenes/town_pictures.py room AREA)."""


class P:
    def __init__(self, id, title, at, text, pic="", who=None, how=""):
        self.id, self.title, self.at, self.text, self.who, self.how = id, title, at, text, who, how
        self.pic = id if pic == "" else pic


MEZ, ROOMS_, HOUSE, HALL, CARAVAN = ("guide-mezeporta.html", "guide-mezeporta-rooms.html", "guide-mezeporta-house.html",
                                     "guide-mezeporta-guild-hall.html", "guide-mezeporta-caravan.html")
a = lambda page, words: '<a href="/%s">%s</a>' % (page, words)

# room id: page, title, area (its plan and portraits), box of the plan (x0, z0, x1, z1) or None, light, hero picture, way in, intro, places
ROOMS = [
    dict(id="square", page=MEZ, title="The counters and shops", area=200, box=(7250, 500, 12750, 6550), light=1.15, open_air=True,
         hero="square-counters", more=["square-shops", "square-east"], way="In Mezeporta Square.", show_way=False,
         intro="You arrive in the south. Go straight on and down the wide stairs: the ring of counters is in front of you, the three shops "
               "are on the left, the festival stalls on the right, and the gate for your quest is at the back.",
         places=[
             P("general-counter", "General Quest Counter", (9440, 3635),
               "Every quest below G Rank: Hunter, Event, Daily, Special, Clan and Caravan Quests. The lady in black and orange.", who="200-28",
               how="On the left side of the counter ring, the lady in black and orange."),
             P("series-counter", "Series Quest Counter", (9440, 3845),
               "The story quests, one series at a time, and the <b>Item exchange</b>, where you trade items. The lady in yellow. "
               "See " + a("source.html?id=series-exchange", "everything she trades") + ".", who="200-eb",
               how="On the left side of the counter ring, the lady in yellow."),
             P("g-rank-counter", "G Rank Quest Counter", (9675, 3740),
               "All G Rank quests, with their Event Quests and the Conquest・Shiten Quests. The lady with the parasol.", who="200-f3",
               how="On the left side of the counter ring, the lady with the parasol."),
             P("guild-master", "Guild Master", (10335, 3740),
               "SR and Transcend menus, My Missions tickets, and the Goocoo Quests, once you have said yes to the Felyne Caretaker in "
               + a(HOUSE + "#garden-caretaker", "My Garden") + ". She has two swords on her back.", who="200-40",
               how="On the right side of the counter ring, the lady with two swords on her back."),
             P("route-counter", "Route Quest Counter", (10556, 3635),
               "The " + a("guide-frontier-events.html#pallone-fest", "Pallone Fest") + " menu, while a run is on. Look for the red lanterns.",
               who="200-4f", how="On the right side of the counter ring, between the red lanterns."),
             P("match-counter", "HS Match/Other", (10556, 3845),
               "The game's counter for Hunting Skill matches. We have not checked what works here on our server.", who="200-42"),
             P("diva-counter", "Felyne Attendant", (10406, 3945),
               "The Diva Defense menu: gems, songs, the Diva shops and your rewards. See the " + a("diva-defense-guide.html", "Diva Defense guide") + ".",
               who="200-f6", how="The Felyne in white in front of the counter ring, on the right."),
             P("grocer", "Mama Grocer", (8305, 2645),
               "Ingredients for your bento. " + a("source.html?id=grocer", "What she sells") + ", and " + a("food.html", "what to cook with it") + ".",
               who="200-79", how="In the shop building on the left, the counter on the right."),
             P("general-store", "General Store", (8177, 2887),
               "Potions, traps, ammo and books, the GCP Exchange, the Gacha Coin Store, furniture and farm tools. "
               + a("source.html?id=general-store", "What it sells") + ".", who="200-7c",
               how="In the shop building on the left, the counter in the middle."),
             P("combo-shop", "Combo Shop Master", (8018, 3195),
               "Special combinations, and items for combining. " + a("source.html?id=combo-shop", "What he sells") + " and "
               + a("source.html?id=combiner", "what he combines") + ".", who="200-7a",
               how="In the shop building on the left, the counter on the left."),
             P("house-door", "Door to your house", (7945, 3876),
               "One door for " + a(HOUSE, "My House, My Garden, My Gallery, My Tore, My Support and My Missions") + ". Pick the one you want.",
               how="The dark doorway to the left of the shops."),
             P("item-box", "Item box", (8117, 3544), "Your box. There are more by the notice boards, by the Guild Hall and on the green."),
             P("depart-gate", "The gate", (10000, 881), "Walk out here when you have taken a quest. It leads to your quest."),
             P("boards", "Notice boards", (10770, 2240), "Between the gate and the Blacksmith, with an item box in front.", pic="bounty-board"),
             P("smithy-door", "Door to the Blacksmith", (11608, 2506),
               "Weapons, armour, sigils, the gacha and your gift box. " + a(ROOMS_ + "#blacksmith", "What is inside") + "."),
             P("road-counter", "H.Road/Sky Corridor counter", (11710, 3155),
               "The " + a("guide-frontier-hunters-road.html", "Hunting Road") + " and the " + a("sky-corridor.html", "Sky Corridor")
               + ": quests, the Road shop and your rewards. The lady in grey, between two paper lamps. "
               + a("source.html?id=road-shop-0", "What the Road shop sells") + ".", who="200-26",
               how="The first stall on the right, between two paper lamps."),
             P("festival-counter", "Festival/Tournament Counter", (11870, 3600),
               "Hand in your souls here in the " + a("guide-frontier-events.html#hunter-festival", "Hunter Festival")
               + ", see how the teams are doing and take your prizes.", who="200-b3", how="The second stall on the right."),
             P("winner-counter", "Winner Quest Counter", (11805, 3882),
               "The Winners Quests, for the team that won the festival. A Felyne in a red and blue coat.", who="200-77",
               how="On the right side of the square, the Felyne in a red and blue coat."),
             P("rasta-door", "Door to the Rasta Bar", (9163, 5946),
               "On the left, halfway down the stairs, beside the second Legend Rasta Counter. " + a(ROOMS_ + "#rasta-bar-room", "What is inside") + ".", who="200-e0"),
             P("fountain-door", "Door to the Prayer Fountain", (10803, 5956),
               "On the right, halfway down the stairs. " + a(ROOMS_ + "#prayer-fountain", "This is where the Diva is") + ".", pic=None),
         ]),
    dict(id="green", page=MEZ, title="The green and the way to the Guild Hall", area=200, box=(8900, 4700, 16500, 11500), light=1.1, open_air=True,
         hero="square-tents", way="On the green south-east of Mezeporta Square.", show_way=False,
         intro="East of the stairs is a green with tents, benches and a campfire. The path at its end goes to the Caravan.",
         places=[
             P("arrival", "Where you arrive", (10030, 11060), "The counters and shops are straight ahead, down the stairs.", pic="square"),
             P("guide-lady", "Guide", (10494, 7698),
               "Her <b>Receive Items</b> menu gives you what was sent to you: event prizes, gifts and items to make up for a problem. Your "
               + a("login-gifts.html", "login gifts and seasonal gifts") + " wait here too.", who="200-7e",
               how="At the round red counter on the grass, a little to the right as you arrive."),
             P("instructor-cat", "Instructor Apprentice Felyne", (9555, 7728), "Stands on a red stool near the Guide.", who="200-c9"),
             P("caravan-road", "Road to the Caravan", (11833, 8534),
               "Follow the path past the Gatekeeper to the " + a(CARAVAN, "Pallone Caravan") + ". Open from HR 17.", who="200-c2"),
             P("guild-counter", "Clan Counter Officer", (13697, 5953),
               "Start a guild here, or find one and ask to join. See " + a("guide-frontier-guild.html", "Guild and Guild Hall") + ". "
               "Your guild also picks its " + a("guild-missions.html", "guild missions") + " here.", who="200-7d",
               how="Up on the east side, next to the Guild Hall."),
             P("hall-door", "Guild Hall", (13584, 5147), "The door to " + a(HALL, "your guild's hall") + ". You need to be in a guild.", pic=None),
             P("song-collector", "Song Collector", (14090, 6284), "His table is just south of the Clan Counter Officer.", who="200-c1", pic=None),
             P("salon-door", "Beauty Salon", (15285, 9054), "The tent where you " + a(ROOMS_ + "#beauty-salon", "change your hair and face") + ".", pic=None),
             P("other-tents", "Two more tents", (14105, 9692),
               "The Special Event House and the Suspicious Cat Hideout. We have not checked whether they ever open on our server.", pic=None),
         ]),

    dict(id="blacksmith", page=ROOMS_, title="Blacksmith", area=257, box=(2900, 2250, 5450, 5280), light=1.75,
         hero="blacksmith", way="The Blacksmith's door is at the back right of Mezeporta Square.",
         intro="Walk up to the long counter with the green cloth. The big ovens are behind it.",
         places=[
             P("master-blacksmith", "Master Blacksmith", (4220, 3565),
               "Makes and upgrades weapons, armour and decorations, and opens your equipment box. "
               + a("source.html?id=smithy-decorations", "All decorations") + ", " + a("weapons.html", "all weapons") + ", " + a("armor.html", "all armour") + ".",
               who="257-55", how="Behind the middle of the long counter, at the green cloth."),
             P("master-felyne", "Master Felyne", (4045, 3648), "The cat smith on the counter: sigils, and gear for your Partnya.", who="257-e1",
               how="On the long counter, left of the Master Blacksmith."),
             P("smithy-assistant", "Smithy's Assistant", (4916, 3689),
               "The gift box desk. Daily rewards and the HRP tickets from your quests wait here.", who="257-aa", how="At the right end, behind the red cloth."),
             P("gacha-smithy", "Gacha Felyne", (4477, 4373),
               "The only one who opens the " + a("guide-frontier-systems.html#gacha", "gacha") + ", and the place to trade Frontier Points. You also find one in every Guild Hall. "
               "There is none out in the square.", who="257-f4", how="On the floor to the right as you come in."),
             P("tower-felyne", "SC Gear Felyne", (3826, 4055),
               "Makes and improves " + a("tower-weapons.html", "Sky Corridor weapons") + ", their gems and sigils, and mixes gems.", who="257-27",
               how="On the floor to the left, in front of the counter."),
             P("warehouse", "Warehouse chests", (3389, 3821), "10 more pages for items and 10 for gear. Open them as often as you like.", pic=None),
         ]),
    dict(id="rasta-bar-room", page=ROOMS_, title="Rasta Bar", area=211, box=(5200, 6050, 10950, 9950), light=1.6,
         hero="rasta-bar", way="The Rasta Bar's door is on the left of the stairs in Mezeporta Square, halfway down.",
         intro="All the Legendary Rastas sit or stand around here, each with their own weapon type.",
         after="rastas",
         places=[
             P("legend-rasta-counter", "Legend Rasta Counter", (7860, 6750), "The counter for the Legendary Rastas. The man in red.", who="211-c8",
               how="At the bar, the man in red."),
             P("rasta-counter", "Rasta Counter", (8150, 6750),
               "The counter for " + a("guide-frontier-house.html#rastas", "Rastas") + ", the hunters of other players. The man in blue.", who="211-e8",
               how="At the bar, the man in blue."),
             P("partner-guide", "Partner Guide Felyne", (7545, 6879),
               "Made a mistake with your Partner? This cat parts you, and you can start again. It deletes the Partner for good.", who="211-fa",
               how="The cat next to the bar."),
             P("kaiji", "Kaiji Ito", (8012, 8220),
               "Talk to him and say yes to get the item for his quests. " + a("source.html?id=npc-kaiji-ito", "What you get") + ".", who="211-29",
               how="Straight ahead as you come in."),
             P("man-in-coat", "Man in Coat", (7462, 7724),
               "Also gives an item that opens his quests. " + a("source.html?id=npc-man-in-coat", "What you get") + ".", who="211-2a",
               how="On the lower floor, to the left as you come in."),
             P("yorha-member", "YoRHa Member", (7477, 7775),
               "Stands next to the Man in Coat. " + a("source.html?id=npc-yorha-member", "What you get") + ".", pic=None,
               how="On the lower floor, next to the Man in Coat."),
             P("frau", "Legendary Rastas", (9363, 6468),
               "Talk to one of them to take a " + a("guide-frontier-house.html#partner", "Partner") + " with their weapon. This is Frau, with her Dual Swords.",
               who=None, how="They sit and stand all around the room. This one is Frau."),
         ]),
    dict(id="prayer-fountain", page=ROOMS_, title="Prayer Fountain", area=379, box=None, light=1,
         hero="fountain", way="The Prayer Fountain's door is on the right of the stairs in Mezeporta Square, halfway down.",
         intro="A pool in a cave, where the Diva is. Her story is told here. See " + a("guide-frontier-g-rank.html#diva-quests", "Diva quests") + ".",
         places=[
             P("diva", "The Diva", (5292, 7363),
               "Once you have finished the third chapter of her story you can give her presents, and she sings for a Diva Song Gem.", who=None, pic=None),
             P("fountain-cats", "Felyne Attendants", (7600, 8800), "Three Felynes in white look after the Diva. Talk to them to start her story.", who="379-f8"),
         ]),
    dict(id="beauty-salon", page=ROOMS_, title="Beauty Salon", area=201, box=None, light=1,
         hero="salon", way="The Beauty Salon is the tent at the south end of the green.",
         intro="Change your hunter's looks here. The Restyle Points it costs are filled up to 99 at every login.",
         places=[P("beautician", "Felyne Beautician", (8070, 8920), "Has scissors for claws, and is always busy.", who="201-93", pic=None)]),
    dict(id="hs-venue", page=ROOMS_, title="Hunting Skill Venue", area=286, box=None, light=1,
         hero=None, way="A lobby of its own.",
         intro="A round stone room for Hunting Skill matches. We have not checked which matches work on our server.",
         places=[
             P("hs-counter", "HS Equipment Counter", (9635, 9999), "The desk with the blue cloth.", who="286-f0"),
             P("hs-match", "HS Match Counter", (10269, 9816), "The lady in orange.", who="286-f2"),
         ]),
    dict(id="public-bar-room", page=ROOMS_, title="Public Bar and Exchange Bar", area=210, box=None, light=1,
         hero="public-bar", more=["exchange-bar"], way="These are lobbies: you get there when you join one.",
         intro="Lobbies look like this. They have the same people as the square: all quest counters, the three shops, the Guild Master, the "
               "Hunting Road counter and a Gacha Felyne, so you don't have to go back for a quest.",
         places=[]),

    dict(id="my-house", page=HOUSE, title="My House", area=174, box=(1200, 1500, 3340, 3600), light=1.25,
         hero="my-house-2", more=["my-house-1"], way="Take the house door in Mezeporta Square, left of the shops, and choose My House.",
         intro="Your house starts small and grows with the house expansions from the General Store. The big picture and the map show the second size, "
               "the small picture shows the first one. There is a third size too; we have no picture of it yet.",
         places=[
             P("house-bed", "Bed", (2376, 2527), "Lie down to save.", pic=None),
             P("house-bookshelf", "Bookshelf", (2720, 1850), "Your hunting record and titles. You choose the title above your name here.", pic=None),
             P("house-box", "Item box", (2785, 2945), "Your items and gear.", pic=None),
             P("house-meal", "Dining tables", (2215, 2850), "Meals for you and your guests.", pic=None),
             P("house-waiter", "Felyne Waiter", (2252, 2268), "Cooks your meals.", who="173-71", pic=None),
             P("house-beautician", "Felyne Beautician", (2657, 2790), "Walks around with scissors for claws.", who="173-6f", pic=None),
         ]),
    dict(id="my-garden", page=HOUSE, title="My Garden", area=265, box=(8152, 8300, 11350, 11500), light=1.2, open_air=True,
         hero="garden", way="Take the house door in Mezeporta Square, left of the shops, and choose My Garden.",
         intro="The garden for your Goocoos, with tools that collect materials for you. See " + a("guide-frontier-house.html#guku-farm", "Gu-ku Farm") + ".",
         places=[
             P("garden-tools", "Straw Hat Felyne", (9910, 9415), "Sits on the tree stump. Use one of the farm tools after each quest.", who="265-94",
               how="On the big tree stump in the middle of the garden."),
             P("garden-delivery", "Delivery Felyne", (9720, 10325), "Moves items between the hunters on your account.", who="265-95"),
             P("garden-caretaker", "Felyne Caretaker", (11178, 10273),
               "Looks after your Goocoos, and starts it all: say yes to him, then ask the Guild Master for the " + a("guide-frontier-house.html#getting-gukus", "egg quests") + ".",
               who="265-ea", how="At the far right end of the garden."),
             P("garden-lost-cat", "Lost &amp; Found Felyne", (10760, 9326), "Is only sometimes here after a quest. Find what he lost and he gives you something for it.", who="265-a3",
               how="He is only sometimes there."),
         ]),
    dict(id="my-tore", page=HOUSE, title="My Tore", area=205, box=(3500, 2600, 6690, 6742), light=1.2, open_air=True,
         hero="tore", way="Take the house door in Mezeporta Square, left of the shops, and choose My Tore.",
         intro="Where your Poogie lives. See " + a("guide-frontier-house.html#pugi-farm", "My Tore") + " for points, outfits and cuffs.",
         places=[
             P("tore-sister", "Your manager", (5782, 4500), "One of three sisters runs the place for you: Eldest, Middle or Youngest. This is the eldest. Collect your points from her every day.",
               who="205-8a", pic=None, how="One of three sisters. This is the eldest."),
             P("tore-secretary", "Guild Secretary", (5055, 3734), "On the hill at the back, under the sunshade.", who="205-8d",
               how="On the hill at the back, under the sunshade."),
             P("tore-agency", "Agency Felyne", (5600, 3750), "Stands beside the Guild Secretary's hill.", who="205-25",
               how="Beside the Guild Secretary's hill."),
         ]),
    dict(id="my-support", page=HOUSE, title="My Support", area=283, box=None, light=1.1, open_air=True,
         hero="support", way="Take the house door in Mezeporta Square, left of the shops, and choose My Support.",
         intro="The island for your Halk and your Partnyas.",
         places=[P("halk-instructor", "Halk Instructor", (9870, 7083),
                   "Everything about your " + a("guide-frontier-house.html#halks", "Halk") + ", and <b>Hire Partnya</b> for a cat to take along.", who="283-ec")]),
    dict(id="my-missions", page=HOUSE, title="My Missions", area=340, box=None, light=1,
         hero=None, way="Take the house door in Mezeporta Square, left of the shops, and choose My Missions.",
         intro="A round tent with two instructors. See " + a("guide-frontier-hunter-rank.html#my-missions", "My Missions") + ".",
         places=[
             P("hiden-s", "Hiden Instructor S", (8240, 6820), "Has the quests that raise the last stats of your Book of Secrets.", who=None),
             P("hiden-r", "Hiden Instructor R", (7750, 6820), "Has more challenges.", pic=None),
         ]),
    dict(id="my-gallery", page=HOUSE, title="My Gallery", area=264, box=None, light=1,
         hero="gallery", way="Take the house door in Mezeporta Square, left of the shops, and choose My Gallery.",
         intro="A bare room for you to furnish. Buy furniture at the General Store under Farm &amp; Furniture.",
         places=[P("gallery-secretary", "Tournament Secretary", (2700, 2950), "Scores your room for the Decor Derby.", who="264-96", pic=None)]),

    dict(id="hall-small", page=HALL, title="The first hall", area=202, box=(3500, 3250, 6700, 6450), light=1.5,
         hero="hall-1", way="The Guild Hall's door is up on the east side of Mezeporta Square.",
         intro="A tent with long tables. Your guild starts here.",
         places=[
             P("hall-quest", "Quill Felyne", (5980, 4333), "The guild's quest counter. It opens the same menu as the General Quest Counter, and has the Clan Quests.",
               who="202-98", how="At the desk with the big feather, on the right."),
             P("hall-gacha", "Gacha Felyne", (6074, 4655), "The " + a("guide-frontier-systems.html#gacha", "gacha") + ", so you can draw without going to the Blacksmith.", who="202-f4"),
             P("h1-store", "Guild store", (6220, 5022), "A Felyne that is also called Gacha Felyne, but it runs the shop.", who="202-99", pic=None),
             P("h1-treasure", "Treasure Felyne", (5962, 5717), "Sends your Partnyas on treasure hunts.", who="445-24", pic=None),
             P("h1-instructor", "Instructor", (4914, 4106), "The old hunter at the back.", who="202-f1", pic=None),
         ]),
    dict(id="hall-middle", page=HALL, title="The second hall", area=203, box=(3720, 3725, 6280, 6320), light=1.6,
         hero="hall-2", way="The Guild Hall's door is up on the east side of Mezeporta Square.",
         intro="A big wooden hall with a waterfall outside the window.",
         places=[
             P("hall-store", "Guild store", (5000, 6080),
               "The game calls this cat Gacha Felyne too, but it runs the shop: food you can't buy in town, Poogie Crackers and the Exchange Ticket. "
               + a("source.html?id=guild-store", "What it sells") + " and " + a("source.html?id=guild-ticket-exchange", "what it trades for Guild Tickets") + ".",
               who="202-99", how="The Felyne in front of the green cloth. Every hall has one; the map shows the second hall."),
             P("h2-quest", "Quill Felyne", (6060, 6060), "The guild's quest counter.", who="202-98", pic=None),
             P("h2-treasure", "Treasure Felyne", (5625, 6120), "Sends your Partnyas on treasure hunts.", who="445-24", pic=None),
             P("h2-gacha", "Gacha Felyne", (3872, 4659), "The gacha.", who="202-f4", pic=None),
             P("h2-instructor", "Instructor", (5498, 4218), "The old hunter, by the tables.", who="202-f1", pic=None),
         ]),
    dict(id="hall-large", page=HALL, title="The third hall", area=204, box=(3100, 5450, 6900, 9200), light=1.55,
         hero="hall-3", way="The Guild Hall's door is up on the east side of Mezeporta Square.",
         intro="The biggest one, with a kitchen, a jetty for the Adventure Boat and a G Rank counter.",
         places=[
             P("hall-boat", "Adventure Felyne", (6085, 6335), "Sends out the " + a("guide-frontier-guild.html#adventure-boat", "Adventure Boat") + ". It is away for 6 hours.",
               who="204-fb", how="In the third hall, by the jetty."),
             P("h3-chef", "Felyne Chef", (3388, 7750), "Eat what your guild has cooked. Dishes stay for 7 days.", who="445-fc", pic=None,
               how="In the kitchen of the third hall."),
             P("h3-treasure", "Treasure Felyne", (4665, 8910), "Sends your Partnyas on treasure hunts. " + a("source.html?id=guild-treasure-0", "What you can get") + ".", who="445-24", pic=None,
               how="The Felyne with the big hat. Every hall has one; the map shows the third hall."),
             P("h3-store", "Guild store", (5451, 9071), "The guild's shop.", who="445-99", pic=None),
             P("h3-g-rank", "G Rank Quest Counter", (6190, 9124), "The same G Rank quests as in town.", who="445-f3", pic=None),
             P("h3-quest", "Quill Felyne", (6340, 9100), "The guild's quest counter.", who="445-98", pic=None),
             P("h3-gacha", "Gacha Felyne", (3689, 8855), "The gacha.", who="445-f4", pic=None),
             P("h3-instructor", "Instructor", (6121, 7374), "The old hunter, on the right side.", who="204-f1", pic=None),
         ]),
    dict(id="hall-special", page=HALL, title="The special hall", area=445, box=(3100, 3932, 6900, 9320), light=1.2,
         hero="hall-diva", way="In the special Guild Hall, in week 3 of Diva Defense.",
         intro="The game lends this hall in week 3 of Diva Defense to guilds that did well in the guild week. See "
               + a("diva-defense-guide.html#week-3", "Week 3") + ". It has everything the third hall has, and the Diva herself.",
         places=[
             P("diva-hall", "The Diva", (5000, 4524), "She stands out on the water. Her song is free here: talk to her Felyne, and everyone from your guild in the hall gets it.", who=None),
             P("hall-coin-shop", "Felyne Attendant", (3850, 5970),
               "Has the coin shop. " + a("source.html?id=diva-coin-shop", "What you get for Diva coins") + ".", who="445-f6",
               how="By the water, on the left."),
             P("hall-g-rank", "G Rank and Quill Felyne", (6240, 9234), "Both quest counters are side by side.", who="445-f3"),
             P("hall-treasure", "Treasure Felyne", (4670, 9050),
               "Sends your Partnyas on treasure hunts, and tells you what they found. " + a("source.html?id=guild-treasure-0", "What you can get") + ".",
               who="445-24", how="The Felyne with the big hat in front of the notice board."),
             P("hall-chef", "Felyne Chef", (3388, 7750), "Eat what your guild has cooked. See " + a("guide-frontier-guild.html#special-cooking", "Guild Special Cooking") + ".", who="445-fc"),
             P("h4-store", "Guild store", (5451, 9071), "The guild's shop.", who="445-99", pic=None),
             P("h4-gacha", "Gacha Felyne", (3710, 8975), "The gacha.", who="445-f4", pic=None),
             P("h4-boat", "Adventure Felyne", (6085, 6335), "The Adventure Boat.", who="204-fb", pic=None),
         ]),

    dict(id="caravan-deck", page=CARAVAN, title="The Pallone Caravan", area=260, box=(1300, 2600, 9500, 7900), light=1.05, open_air=True,
         hero="caravan", way="Follow the path on the green of Mezeporta to the Caravan (from HR 17).",
         intro="First talk to Kiel for your Caravan Jewel: without it you can't take Caravan quests.",
         places=[
             P("kiel", "Kiel, the Boss", (5360, 6000),
               "Gives you your Caravan Jewel. You sign up for the Raviente siege here, and get " + a("source.html?id=raviente", "your rewards") + " for it.", who="260-b4",
               how="On the yellow rug by the campfire."),
             P("caravan-counter", "Caravan Quest Counter", (6975, 5062), "★ Rank, G Rank, Pioneer and Great Slaying Quests. The green tent.", who="260-b6",
               how="In the green tent."),
             P("great-slaying", "Great Slaying Felyne", (8703, 6229), "Your contact for the " + a("guide-frontier-events.html#raviente", "Raviente siege") + ".", who="260-e5"),
             P("caravan-shop", "Felyne Shopkeeper", (6590, 6690), "Sells things for the trip.", who="260-b7"),
             P("caravan-combo", "Combo Shop Master", (7550, 7010), "The same trade as in town, down by the water.", who="260-7a", pic=None),
             P("caravan-grocer", "Mama Grocer", (5860, 6920), "Food for your bento, also by the water.", who="260-79", pic=None),
             P("lounge-mama", "Lounge Store Mama", (3100, 7300), "The shop on the upper deck.", who="260-bc"),
             P("balloonist", "Felyne Balloonist", (4868, 6697), "For pioneering. That does not work on our server yet.", who="260-bb"),
             P("caravan-support", "Support Felyne", (7650, 5350), "Between the green and the yellow tent. We have not checked what this one does.", who=None, pic=None),
             P("changing-tent", "Changing Room", (8000, 5720), "The yellow tent. Change your gear inside.", who=None),
             P("guest-house-door", "Bridge to the Guest House", (2530, 5170), "Over the bridge is " + a(CARAVAN + "#guest-house-room", "the Guest House") + ".", who=None),
             P("caravan-box", "Item box", (6320, 4920), "By the quest board. There is another one next to the Felyne Shopkeeper.", pic=None),
         ]),
    dict(id="guest-house-room", page=CARAVAN, title="Guest House", area=262, box=(2100, 4300, 5100, 7100), light=1.45,
         hero="guest-house", way="At the Caravan, go over the bridge to the Guest House.",
         intro="Two shops downstairs, and stairs up to the second floor.",
         places=[
             P("special-store", "Special Item Store", (4413, 5678), "Items you buy with zenny. " + a("source.html?id=town-shop", "What it sells") + ".", who="262-c3",
               how="Downstairs, on the right."),
             P("special-workshop", "Special Workshop Master", (2800, 5678), "Works on your Caravan Jewel. See " + a("guide-frontier-events.html#caravan-gems", "Caravan Gems") + ".",
               who="262-c4", how="Downstairs, on the left."),
         ]),
    dict(id="guest-house-upstairs", page=CARAVAN, title="Guest House, second floor", area=263, box=None, light=1,
         hero="asier", way="Up the stairs in the Guest House.",
         intro="Asier is up here, with two Felynes.",
         places=[
             P("asier-who", "Asier", (3593, 4918), "The old guide says he gives you a two-hour bonus for 200,000. We have not checked this here.", who="263-cb", pic=None),
             P("felyne-scholar", "Felyne Scholar", (2794, 5917), "Walks up and down between the books.", who="263-cd"),
         ]),
    dict(id="mezfes", page=CARAVAN, title="MezFes grounds", area=462, box=None, light=1, open_air=True,
         hero="mezfes", more=["mezfes-wide"], way="Choose the MezFes world when you log in.",
         intro="The MezFes is a world of its own and is open every day. The games and the point exchange are at the big stand, at the end of the red carpet. "
               "See " + a("events.html", "Events") + ".",
         places=[]),
]

PAGES = [  # file, title, name on tiles and in lists, description, card picture, its line, lead
    (MEZ, "Mezeporta: map, shops and people", "Mezeporta Square",
     "Mezeporta Square in Monster Hunter Frontier ZZ on Hunsterverse: numbered maps, every quest counter, shop and door, with pictures of who "
     "stands where.", "square", "Every counter, shop and door on two maps.",
     "Who stands where in town, and what each of them does for you. Pick a number on a map to jump to it."),
    (ROOMS_, "Blacksmith, bars and other rooms", "Blacksmith and bars",
     "The Blacksmith, Rasta Bar, Prayer Fountain, Beauty Salon and lobbies of Mezeporta on Hunsterverse, with maps, pictures and who does what.",
     "blacksmith", "The Smithy, the gacha, the Legendary Rastas and the Diva.",
     "The rooms around Mezeporta Square, and who you meet in them."),
    (HOUSE, "My House, My Garden and My Tore", "Your house",
     "My House, My Garden, My Tore, My Support, My Missions and My Gallery on Hunsterverse: how to get there, maps, pictures and who does what.",
     "garden", "Garden, Poogie, Halk, missions and gallery.",
     "One door in the square leads to all your own rooms. This is what is in them."),
    (HALL, "The Guild Halls", "Guild Halls",
     "All four Guild Halls on Hunsterverse with maps and pictures: guild store, treasure hunts, Adventure Boat, kitchen, and the special hall "
     "with the Diva.", "hall-3", "Three sizes, and one with the Diva.",
     "Which hall you get depends on your guild's rank. Here are all of them, with the people inside."),
    (CARAVAN, "Pallone Caravan and MezFes", "Caravan and MezFes",
     "The Pallone Caravan, its Guest House and the MezFes grounds on Hunsterverse: the map, every counter and shop, and how to get there.",
     "caravan", "Kiel, the Raviente siege, two shops and a festival.",
     "Two places outside the square: the Caravan by the sea, and the MezFes."),
]

# The Legendary Rastas: portrait, name, weapon type (the game's own gear table, hvmhfz_re tools/scenes/people.py geared()).
RASTAS = [("211-d5", "Flora", "Sword and Shield"), ("211-da", "Frau", "Dual Swords"), ("211-dc", "Lea", "Great Sword"), ("211-dd", "Keith", "Long Sword"),
          ("211-d6", "Guinelle", "Hammer"), ("211-de", "Circa", "Hunting Horn"), ("211-df", "Edward", "Lance"), ("211-db", "Taizo", "Gunlance"),
          ("211-23", "Leila", "Tonfa"), ("211-01", "Chloe", "Switch Axe F"), ("211-2e", "Graham", "Magnet Spike"),
          ("211-d8", "Tiala", "Light Bowgun"), ("211-d9", "Uwel", "Heavy Bowgun"), ("211-d7", "Natasha", "Bow")]

# Places outside Mezeporta that a guide explains: id, title, area number, the guide's anchor (None: only a picture in the text).
# <!-- place:grounds --> in a guide writes a tile for each with an anchor on that page, <!-- place:ground:ID --> one picture.
# Drawn from the hunting stage of that number (hvmhfz_re data/place_pictures.tsv, ground-ID). Not here, because no good picture
# could be drawn: see hvmhfz_re docs/place-pictures.md.
OUTSIDE = [("jungle", "Jungle", 110, "map-jungle"), ("desert", "Desert", 146, "map-desert"),
           ("great-forest", "Great Forest", 226, "map-great-forest"), ("swamp", "Swamp", 158, "map-swamp"),
           ("snowy-mountains", "Snowy Mountains", 98, "map-snowy-mountains"), ("volcano", "Volcano", 167, "map-volcano"),
           ("forest-and-hills", "Forest and Hills", 21, "map-forest-and-hills"), ("highlands", "Highlands", 249, "map-highlands"),
           ("gorge", "Gorge", 290, "map-gorge"), ("tidal-island", "Tidal Island", 323, "map-tidal-island"),
           ("flower-field", "Flower Field", 365, "map-flower-field"), ("polar-sea", "Polar Sea", 347, "map-polar-sea"),
           ("white-lake", "White Lake", 408, "map-white-lake"), ("painted-falls", "Painted Falls", 425, "map-painted-falls"),
           ("solitude-island", "Solitude Island, where you fight Raviente", 309, None),
           ("hunting-road", "The first area of the Hunting Road", 458, None),
           ("interceptors-base", "The Interceptor's Base", 276, None),
           ("sky-corridor", "The tower of the Sky Corridor", 391, None)]

# item source (data/sources) -> place. A source that is not here has no place: quests, gifts, campaigns, the merit lottery...
SOURCES = {"combo-shop": "combo-shop", "combiner": "combo-shop", "general-store": "general-store", "grocer": "grocer", "town-shop": "special-store",
           "guild-store": "hall-store", "guild-ticket-exchange": "hall-store", "fp-shop": "gacha-smithy", "diva-coin-shop": "hall-coin-shop",
           "diva-shop": "diva-counter", "diva-limited-shop": "diva-counter", "gcp-item-shop": "diva-counter", "diva-list-1": "diva-counter",
           "diva-list-2": "diva-counter", "diva-list-3": "diva-counter", "festa-guild": "festival-counter", "festa-personal": "festival-counter",
           "gem-mixer": "tower-felyne", "tower-smithy": "tower-felyne", "tower-gems": "tower-felyne", "smithy-decorations": "master-blacksmith",
           "armour-refinement": "master-blacksmith", "series-exchange": "series-counter", "sky-present-box": "road-counter",
           "guild-treasure-0": "h3-treasure", "guild-treasure-1": "h3-treasure", "guild-treasure-2": "h3-treasure",
           "welcome-card": "guide-lady", "weekly-card": "guide-lady", "seasonal-gifts": "guide-lady",
           "npc-kaiji-ito": "kaiji", "npc-man-in-coat": "man-in-coat", "npc-yorha-member": "yorha-member", "raviente": "kiel"}
SOURCES.update({"road-shop-%d" % n: "road-counter" for n in range(9)})
SOURCES.update({"gacha-%d" % n: "gacha-smithy" for n in range(101, 112)})

# The counter a quest's path starts with (data/quest-where.json) -> page and place, for the static quest pages
# (db/quest). js/quest.js links the counter's own page instead, /source.html?id=<counter>.
COUNTERS = {"General Quest Counter": MEZ + "#general-counter", "G Rank Quest Counter": MEZ + "#g-rank-counter",
            "Series Quest Counter": MEZ + "#series-counter", "Winner Quest Counter": MEZ + "#winner-counter",
            "Guild Master (Mezeporta)": MEZ + "#guild-master", "H.Road/Sky Corridor": MEZ + "#road-counter",
            "Caravan Quest Counter": CARAVAN + "#caravan-counter"}

# place -> the counters whose quests it gives (/source.html?id=<counter>, COUNTERS in dev/make-quest-counters.py). The guild hall's
# counters open the town counters' menus (dev/quest-where.md, "Who gives quests", which also has the people that give none).
QUESTS = {id: [id] for id in ("general-counter", "g-rank-counter", "series-counter", "guild-master", "winner-counter", "road-counter",
                              "diva-counter", "caravan-counter")}
QUESTS.update({"hall-quest": ["general-counter"], "h2-quest": ["general-counter"], "h3-quest": ["general-counter"],
               "h3-g-rank": ["g-rank-counter"], "hall-g-rank": ["g-rank-counter", "general-counter"]})
