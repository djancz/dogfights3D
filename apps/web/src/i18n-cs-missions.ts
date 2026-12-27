/** Czech texts of the missions: briefings, goals, radio and history. */
export const CS_MISSIONS: Record<string, string | [string, string, string]> = {
  Control: 'Velín',
  'Blue Two': 'Modrá dvě',
  'Blue Three': 'Modrá tři',
  'Blue Four': 'Modrá čtyři',
  'Red Leader': 'Rudá jedna',

  'Morning Patrol': 'Ranní hlídka',
  'A lone Heinkel is flying along the coast from the north and photographs our harbours. It will turn for France as soon as it has what it came for.':
    'Podél pobřeží letí od severu osamělý Heinkel a fotí naše přístavy. Jakmile bude mít, pro co přiletěl, obrátí se k Francii.',
  'Climb east from Folkestone, find it and shoot it down. Its gunners watch the sky behind them, so come in fast and do not stay there.':
    'Vystoupej od Folkestonu na východ, najdi ho a sestřel. Jeho střelci hlídají nebe za sebou, proto útoč rychle a nezdržuj se tam.',
  'In the first days of July 1940 single aircraft scouted the ports of southern England almost every morning. Convoys and harbours were attacked soon after.':
    'V prvních dnech července 1940 zkoumala osamělá letadla přístavy jižní Anglie skoro každé ráno. Brzy nato přišly útoky na konvoje a přístavy.',
  'Shoot down the Heinkel': 'Sestřel Heinkel',
  'Do it before it reaches Folkestone': 'Stihni to dřív, než doletí k Folkestonu',
  'Blue Leader, one visitor off Dover, flying south-west at eight thousand feet.':
    'Modrá jedna, jeden host před Doverem, letí na jihozápad ve dvou a půl tisících metrech.',
  'He is over Folkestone. He will turn for home now.':
    'Je nad Folkestonem. Teď se obrátí k domovu.',
  'Fighters are coming out from Gris-Nez to fetch him. Hurry up.':
    'Od Gris-Nez mu letí naproti stíhačky. Pospěš si.',
  'He is going down! Good shooting, Leader.': 'Padá! Pěkná střelba, veliteli.',

  Convoy: 'Konvoj',
  'Eight steamers with coal are passing Dover. A formation of Heinkels is forming up over Calais, and it does not come alone.':
    'Kolem Doveru pluje osm parníků s uhlím. Nad Calais se řadí svaz Heinkelů a nepřiletí sám.',
  'Keep the bombers away from the ships. Every bomber that turns or falls before it drops its load is worth more than one shot down later.':
    'Nepusť bombardéry k lodím. Každý, který se obrátí nebo spadne dřív, než shodí náklad, má větší cenu než ten sestřelený až potom.',
  'Coastal convoys carried the coal the south needed. On 25 July 1940 dive bombers fell on convoy CW8 off Dover, and fast boats came for it in the night. About eight of its 21 ships were lost.':
    'Pobřežní konvoje vozily uhlí, které jih země potřeboval. 25. července 1940 zaútočily na konvoj CW8 u Doveru střemhlavé bombardéry a v noci si pro něj přijely rychlé čluny. Z jeho 21 lodí se jich ztratilo asi osm.',
  'Protect the convoy': 'Ochraň konvoj',
  'Shoot down bombers': 'Sestřel bombardéry',
  'Lose no ship at all': 'Neztrať ani jednu loď',
  'Bombers with escort are leaving the French coast. They are heading for the ships.':
    'Bombardéry s doprovodem opouštějí francouzské pobřeží. Míří k lodím.',
  'We take the fighters. The big ones are yours.': 'Bereme si stíhačky. Ty velké jsou tvoje.',
  'One of them is burning. Keep at it.': 'Jeden z nich hoří. Jen tak dál.',
  'A ship has been hit!': 'Zasáhli loď!',
  'The convoy sails on. Well done, come home.': 'Konvoj pluje dál. Výborně, vraťte se domů.',

  'Balloons over Dover': 'Balony nad Doverem',
  'Twelve balloons hang over the harbour of Dover, and their cables keep low raiders away. This morning the Messerschmitts want to clear the sky for their bombers.':
    'Nad doverským přístavem visí dvanáct balonů a jejich lana nepouštějí nikoho nízko. Dnes ráno chtějí Messerschmitty uvolnit nebe svým bombardérům.',
  'Fall on them while they are busy with the balloons. Mind the cables: a wing that meets one stays behind.':
    'Vrhni se na ně, dokud mají plné ruce práce s balony. Pozor na lana: křídlo, které o ně zavadí, tam zůstane.',
  'On the morning of 11 August 1940 fighters attacked the balloons of Dover to draw the defenders there, while a large raid went for Portland.':
    'Ráno 11. srpna 1940 útočily stíhačky na doverské balony, aby tam odlákaly obránce, zatímco velký svaz letěl na Portland.',
  'Keep the balloons up': 'Udrž balony ve vzduchu',
  'Shoot down two raiders': 'Sestřel dva útočníky',
  'Raiders low over the Strait, coming straight for Dover harbour.':
    'Útočníci nízko nad průlivem, míří přímo na doverský přístav.',
  'The first balloon is on fire. Where are you, Blue Leader?':
    'První balon hoří. Kde jste, Modrá jedna?',
  'We are losing one balloon after another!': 'Přicházíme o jeden balon za druhým!',
  'They are running for France. The harbour says thank you.': 'Utíkají do Francie. Přístav děkuje.',

  'The Masts of Swingate': 'Stožáry ve Swingate',
  'The masts east of Dover are the eyes of our defence. Without the station at their feet nobody will tell us where the next raid comes from.':
    'Stožáry na východ od Doveru jsou očima naší obrany. Bez stanice pod nimi nám nikdo neřekne, odkud přijde další nálet.',
  'Fighters with bombs are on their way to it. Stop them before they dive. A second wave may follow, so do not chase the first one to France.':
    'Letí na ni stíhačky s pumami. Zastav je dřív, než se vrhnou dolů. Může přijít druhá vlna, takže tu první nehoň až do Francie.',
  'On 12 August 1940 a special unit bombed four radar stations one after the other, Swingate among them. The masts stood, and all four were working again within hours.':
    '12. srpna 1940 bombardovala zvláštní jednotka krátce po sobě čtyři radarové stanice, mezi nimi Swingate. Stožáry vydržely a za několik hodin zase fungovaly všechny čtyři.',
  'Protect the radar station': 'Ochraň stanici radaru',
  'Not one hut destroyed': 'Ani jeden zničený domek',
  'Blue Leader, they are coming for us. Fighters with bombs, south-east of you.':
    'Modrá jedna, jdou po nás. Stíhačky s pumami, jihovýchodně od vás.',
  'One more over the Strait, all alone. Blue Leader, he is yours.':
    'Ještě jeden nad průlivem, úplně sám. Modrá jedna, je tvůj.',
  'Another group, this time from the east!': 'Další skupina, tentokrát od východu!',
  'We have been hit, but we are still on the air!': 'Dostali jsme zásah, ale pořád vysíláme!',
  'Our screens are clear. We can see again thanks to you.':
    'Obrazovky jsou čisté. Díky vám zase vidíme.',

  Scramble: 'Poplach',
  'You are at readiness at Hawkinge. The next raid is for us: bombers for the hangars, fighters for the aircraft that stand around the field.':
    'Máš pohotovost na letišti Hawkinge. Příští nálet patří nám: bombardéry hangárům, stíhačky letadlům kolem plochy.',
  'Get off the ground as soon as the bell rings. Climb away from the raid first, then turn back over the airfield and drive them off.':
    'Jakmile zazní zvonek, vzlétni. Nejdřív stoupej směrem od náletu, pak se vrať nad letiště a zažeň je.',
  'Hawkinge lies a few minutes from France and was attacked again and again in August 1940. Fighters took off between the craters, and the ground crews filled them in by the evening.':
    'Hawkinge leží pár minut letu od Francie a v srpnu 1940 na něj útočili znovu a znovu. Stíhačky vzlétaly mezi krátery a pozemní personál je do večera zasypával.',
  'Defend the airfield': 'Ubraň letiště',
  'Lose no more than two buildings or aircraft': 'Ztrať nejvýš dvě budovy nebo letadla',
  'Scramble! Scramble! Get off the ground!': 'Poplach! Poplach! Vzlétněte!',
  'Fighters first, low over Folkestone. The bombers are some minutes behind them.':
    'Nejdřív stíhačky, nízko nad Folkestonem. Bombardéry jsou pár minut za nimi.',
  'They are over the field! Keep off the hangars, everybody!':
    'Jsou nad letištěm! Všichni pryč od hangárů!',
  'All clear. The strip is open, mind the craters when you land.':
    'Konec poplachu. Dráha je volná, při přistání pozor na krátery.',

  'The Big Raid': 'Velký nálet',
  'The largest formation so far is on its way to London. Every squadron in the south is in the air, and you are the first in its way.':
    'Na Londýn letí největší svaz, jaký jsme zatím viděli. Ve vzduchu jsou všechny letky z jihu a vy mu stojíte v cestě první.',
  'Break up the bombers over the coast. Red Flight joins you from the north. Watch the escort: Major Renner flies with it, and he has shot down more than twenty of us.':
    'Rozbij svaz nad pobřežím. Od severu se připojí Rudý roj. Pozor na doprovod: letí s ním major Renner, který jich od nás sestřelil přes dvacet.',
  'On 15 September 1940 two large raids on London met more fighters than ever before. The losses ended the hope of a quick victory, and the day is remembered as Battle of Britain Day.':
    '15. září 1940 narazily dva velké nálety na Londýn na víc stíhaček než kdy dřív. Ztráty ukončily naděje na rychlé vítězství a ten den se připomíná jako Den bitvy o Británii.',
  'Break up the formation': 'Rozbij svaz',
  'Shoot down Major Renner': 'Sestřel majora Rennera',
  'Many bombers with escort south-east of Dover, thirteen thousand feet. All yours.':
    'Mnoho bombardérů s doprovodem jihovýchodně od Doveru, čtyři tisíce metrů. Jsou vaše.',
  'Red Flight here. We see them. Going for the fighters.':
    'Tady Rudý roj. Vidíme je. Jdeme po stíhačkách.',
  'Their formation is opening up. Again!': 'Jejich svaz se trhá. Ještě jednou!',
  'Renner is down! Drinks are on us tonight.': 'Renner je dole! Večer platíme my.',
  'The rest of them are turning back. Come home, all of you.':
    'Zbytek se obrací. Vraťte se domů, všichni.',

  'Flying Bombs': 'Létající pumy',
  'Pilotless bombs are crossing the Strait on their way to London, low and almost as fast as you. You have about three minutes for each before it is over the coast.':
    'Přes průliv letí na Londýn pumy bez pilotů, nízko a skoro stejně rychle jako ty. Na každou máš asi tři minuty, než bude nad pobřežím.',
  'Wait above their path, turn onto their course early and dive to catch up. Shoot from more than two hundred metres: a ton of explosive goes up in front of you.':
    'Čekej nad jejich dráhou, včas se stoč na stejný kurz a dožeň je střemhlav. Střílej z víc než dvou set metrů: před tebou vybuchne tuna trhaviny.',
  'Thousands of V-1 flying bombs were launched at London from June 1944 on. Nearly four thousand were shot down, about half of them by fighters and half by the guns.':
    'Od června 1944 odstartovaly na Londýn tisíce létajících pum V-1. Skoro čtyři tisíce jich byly sestřeleny, asi polovinu dostaly stíhačky a polovinu děla.',
  'Shoot down flying bombs before they reach the coast':
    'Sestřel létající pumy dřív, než doletí k pobřeží',
  'Let no more than one through': 'Propusť nejvýš jednu',
  'First diver off Gris-Nez, course three one zero, two thousand feet. More behind it.':
    'První puma u Gris-Nez, kurz tři jedna nula, sedm set metrů. Další za ní.',
  'What a bang! That one will not wake anybody in London.':
    'To byla rána! Tahle už v Londýně nikoho nevzbudí.',
  'I take the next one, Leader.': 'Další si beru já, veliteli.',
  'One is over the coast. The guns have it now.': 'Jedna je nad pobřežím. Teď patří dělům.',
  'That is enough to let the guns do the rest. Good work.':
    'To stačí, zbytek zvládnou děla. Dobrá práce.',

  'The Launching Ramp': 'Odpalovací rampa',
  'The bombs come from a ramp at the edge of the woods south-east of Calais. It is made of concrete and steel; only a bomb right beside it will do.':
    'Pumy startují z rampy na kraji lesa jihovýchodně od Calais. Je z betonu a oceli, pomůže jen puma hned vedle ní.',
  'You carry two bombs. The others keep the gunners busy while you dive. If you miss, they will try with theirs, and after that nobody has any.':
    'Neseš dvě pumy. Ostatní zaměstnají střelce, zatímco se vrhneš dolů. Když mineš, zkusí to oni se svými, a pak už žádné nezbudou.',
  'The launching sites were small, well hidden and strongly defended. Heavy bombers dropped thousands of tons on them, fighter-bombers looked for the ones that were left.':
    'Odpalovací rampy byly malé, dobře skryté a silně bráněné. Těžké bombardéry na ně shodily tisíce tun a stíhací bombardéry hledaly ty, které zůstaly.',
  'Destroy the ramp': 'Znič rampu',
  'Silence three guns': 'Umlč tři děla',
  'We go for the guns, Leader. The ramp is yours.': 'Jdeme na děla, veliteli. Rampa je tvoje.',
  'I see it: the rails on the field beside the woods.': 'Vidím ji: ty koleje na poli vedle lesa.',
  'Close, but it still stands. We are going in!': 'Těsně, ale pořád stojí. Jdeme na to!',
  'Direct hit! But look out, fighters from the north-east!':
    'Přímý zásah! Ale pozor, stíhačky od severovýchodu!',

  'The Train to Calais': 'Vlak do Calais',
  'A train with ammunition for the garrison of Calais left Saint-Omer before dawn. It must not arrive.':
    'Ze Saint-Omer vyjel před svítáním vlak se střelivem pro posádku Calais. Nesmí dojet.',
  'Stop the locomotive first, then the wagons cannot run away from you. Come in from the side and pull up in time: the last two wagons carry guns.':
    'Nejdřív zastav lokomotivu, pak ti vagony neutečou. Útoč ze strany a včas to zvedni: na posledních dvou vagonech jsou děla.',
  'In the summer of 1944 fighters attacked every train that moved in northern France by day. By August the railways there ran almost only at night.':
    'V létě 1944 útočily stíhačky na každý vlak, který se v severní Francii pohnul za dne. V srpnu už tam jezdilo skoro všechno jen v noci.',
  'Stop the train before it reaches Calais': 'Zastav vlak dřív, než dojede do Calais',
  'Destroy the wagons': 'Znič vagony',
  'There is steam over the plain, south of Marck.': 'Nad rovinou jižně od Marcku je vidět pára.',
  'The boiler is gone, it stops! Now the wagons.': 'Kotel je pryč, zastavuje! Teď vagony.',
  'Messerschmitts from the south! Somebody called them.':
    'Messerschmitty od jihu! Někdo je zavolal.',

  'The Airfield at Marck': 'Letiště Marck',
  'The last fighters on this side of the Strait stand at Marck, ready to leave for the east. Do not let them go.':
    'V Marcku stojí poslední stíhačky na téhle straně průlivu a chystají se odletět na východ. Nepusť je.',
  'Destroy the aircraft on the ground, then deal with their commander, who will not stay there for long. After that comes the hardest part: bring your squadron home over the sea.':
    'Znič letadla na zemi a pak si to vyřiď s jejich velitelem, který tam dlouho nezůstane. Potom přijde to nejtěžší: přiveď letku přes moře domů.',
  'In September 1944 the front moved along the coast towards the Strait. The garrison of Calais held out until the end of the month, long after its aircraft had gone.':
    'V září 1944 postupovala fronta podél pobřeží k průlivu. Posádka Calais vydržela do konce měsíce, dlouho poté, co její letadla zmizela.',
  'Destroy the aircraft on the ground': 'Znič letadla na zemi',
  'Shoot down Oberst Tauber': 'Sestřel plukovníka Taubera',
  'Return over the coast of England': 'Vrať se nad anglické pobřeží',
  'We take the guns first. Then the line is all yours, Leader.':
    'Nejdřív si vezmeme děla. Pak je celá řada tvoje, veliteli.',
  'Somebody is taking off between the fires. That must be Tauber!':
    'Mezi ohni někdo startuje. To musí být Tauber!',
  'Tauber is down. Let us get out of here!': 'Tauber je dole. Mizíme odsud!',
  'Come home over Folkestone, Blue Flight. Course three zero zero.':
    'Vraťte se přes Folkestone, Modrý roji. Kurz tři nula nula.',
  'We see you, Blue Flight. Welcome home.': 'Vidíme vás, Modrý roji. Vítejte doma.',
};
