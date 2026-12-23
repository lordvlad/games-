/** Compounds: tier header t2..t4, then `a+b`, `a/s+b` (linking s), `a/-e+b` (drops -e), `a+b+c`. */
export const combos = `
t2
  haus+tür haus+tier haus+schuh haus+aufgabe fuß+ball hand+ball schnee+ball wasser+ball fuß+weg hand+schuh
  hand+tuch hand+tasche tisch+tuch kopf+tuch schnee+mann sand+mann eis+mann müll+mann milch+mann schnee+flocke
  regen+bogen pfeil+bogen regen+mantel regen+wurm bücher+wurm holz+wurm regen+tropfen regen+schirm zahn+bürste
  haar+bürste zahn+arzt zahn+creme hand+creme sonne/n+creme buch+laden bild/er+buch lied/er+buch koch+buch
  märchen+buch tag/e+buch bett+decke tisch+decke wolle/-e+decke tür+klingel tür+schloss tür+matte spiel+platz
  sport+platz park+platz zelt+platz markt+platz spiel+zeug feuer+zeug flug+zeug werk+zeug fahren/-en+zeug
  auto+bahn eisen+bahn straße/n+bahn auto+reifen wasser+hahn gas+hahn wasser+fall ab+fall ein+fall zu+fall
  wasser+melone milch+glas milch+kuh eis+bär eis+würfel eis+zapfen eis+creme apfel+baum apfel+saft apfel+kuchen
  sand+kuchen käse+kuchen kirsche/-e+baum birne/-e+baum tanne/n+baum obst+baum brot+messer brot+korb tisch+bein
  stuhl+bein schule/-e+hof bauer/n+hof schule/-e+bus schule/-e+buch schule/-e+tasche schule/-e+weg sand+burg
  sand+kasten brief+kasten blume/n+kasten feuer+wehr kopf+kissen kopf+schmerz finger+nagel bauch+weh flug+hafen
  bahn+hof mond+licht kerze/n+licht sonne/n+schein mond+schein kerze/n+schein stern+schnuppe schiff+fahrt
  wald+weg berg+bahn schuh+schrank tee+kanne tee+löffel ei/er+becher kind/er+zimmer kind/er+garten bücher+regal
  sonne/n+blume sonne/n+brille sonne/n+schirm hund/e+hütte katze/n+futter blume/n+vase blume/n+topf
  blume/n+wiese geburtstag/s+kuchen geburtstag/s+kind arbeit/s+zimmer liebe/s+brief tag/es+licht woche/n+ende
  maus/e+falle rose/n+strauß tomate/n+suppe banane/n+schale jahr/es+zeit pferd/e+stall ente/n+teich vogel+nest
  vogel+haus uhr+turm turm+uhr wand+uhr sand+uhr sonne/n+uhr licht+schalter post+schalter
  ab+flug aus+flug ein+fahrt aus+fahrt durch+fahrt vor+garten vor+hof hinter+hof hinter+haus hinter+tür
  hinter+rad hinter+bein vorder+rad vorder+bein vorder+tür vorder+haus hoch+zeit hoch+bett hoch+bahn
  unter+tasse unter+hemd vor+mittag nach+mittag nach+tisch gegen+wind fern+glas fern+bus fern+licht
  grund+schule haupt+straße vor+schule hinter+kopf haus+dach haus+katze haus+hund haus+maus haus+arzt haus+wand
  haus+schlüssel haus+ente baum+haus holz+haus glas+haus schule/-e+haus wald+haus berg+haus bauer/n+haus
  spiel+haus buch+deckel malen/-en+buch kind/er+buch gäste+buch hand+buch sand+platz tennis+platz fall+schirm
  fall+tür schnee+fall ball+kleid ball+spiel kopf+ball feuer+ball wasser+tropfen wasser+glas wasser+rad
  wasser+farbe wasser+schloss wasser+mann wasser+bett wasser+stand wasser+loch wasser+vogel wasser+rose
  wasser+uhr wasser+tier regen+wasser eis+wasser tafel+wasser see+wasser fluss+wasser koch+wasser sonne/n+licht
  sonne/n+schutz sonne/n+dach sonne/n+milch sonne/n+bank sonne/n+wind kirche/-e+gang sand+bank sand+stein
  sand+papier sand+weg sand+boden sand+schloss bahn+fahrt bahn+karte bahn+station bahn+wärter bahn+brücke
  fahren/-en+bahn eis+bahn rollen/-en+bahn flug+bahn schule/-e+tag schule/-e+jahr schule/-e+stunde
  schule/-e+garten schule/-e+glocke schule/-e+freund schule/-e+ende schule/-e+bank schule/-e+zeit
  schule/-e+essen.n schule/-e+arzt schule/-e+sport schule/-e+kind schule/-e+pause fahren/-en+schule
  sport+schule koch+schule wald+schule nacht+schule brief+tasche brief+taube brief+kopf brief+post brief+bogen
  turm+hahn turm+fenster turm+zimmer turm+glocke schloss+turm tor+turm mauer+turm kopf+salat kopf+stand
  kopf+arbeit kopf+haar kopf+nuss pferd/e+kopf fisch+kopf puppe/n+kopf hand+werk hand+arbeit hand+bürste
  hand+spiegel hand+wagen hand+schlag hand+stand hand+korb hand+puppe hand+spiel hand+kante hand+schrift
  fuß+boden fuß+nagel fuß+bank fuß+matte fuß+ende fuß+brett tisch+fuß stuhl+fuß lampe/n+fuß feuer+stein
  feuer+holz feuer+platz feuer+werk feuer+schiff feuer+rad feuer+eimer feuer+schale feuer+korb feuer+schein
  wald+feuer holz+feuer freude/n+feuer lauf+feuer luft+schiff luft+post luft+loch luft+druck luft+schloss
  luft+raum luft+fahrt luft+kissen luft+bild berg+luft land+luft see+luft stadt+luft wald+luft druck+luft
  tag/es+zeit tag/es+karte arbeit/s+tag spiel+tag markt+tag regen+tag jahr/es+tag woche/n+tag kind/er+tag
  zeit+raum zeit+druck zeit+maschine schlaf+zeit spiel+zeit nacht+zeit leben/s+zeit regen+zeit uhr+zeit
  lauf+zeit fahrt+zeit flug+zeit land+straße land+haus land+kreis land+leben land+arzt land+weg märchen+land
  berg+land stein+zeit stein+brücke stein+mauer stein+boden stein+garten stein+kreis mond+stein spiel+zimmer
  spiel+karte spiel+wiese spiel+uhr spiel+ball spiel+bank spiel+stein spiel+tisch spiel+mann spiel+hose
  brett+spiel karte/n+spiel würfel+spiel kind/er+spiel finger+spiel sport+spiel schlag+zeug schlag+baum
  schlag+loch schlag+ball schlag+licht blitz+schlag glocke/n+schlag rad+schlag faust+schlag weg+marke berg+weg
  garten+weg rad+weg wasser+weg holz+weg wiese/n+weg park+weg leben/s+weg luft+weg bild+schirm bild+tafel
  bild+karte wand+bild welt+bild tisch+lampe tisch+platte tisch+kante tisch+uhr tisch+kerze tisch+karte
  tisch+messer tisch+glocke nacht+tisch garten+tisch kind/er+tisch glas+tisch holz+tisch werk+tisch
  essen.v/-en+tisch stuhl+kreis stuhl+kissen kind/er+stuhl garten+stuhl korb+stuhl schule/-e+stuhl tür+rahmen
  tür+knopf tür+schlüssel tür+glocke tür+bogen tür+kette garten+tür zimmer+tür auto+tür schrank+tür glas+tür
  holz+tür fenster+tür stall+tür bus+tür käfig+tür käse+brot bauer/n+brot brot+dose tier+garten tier+futter
  tier+freund tier+welt kind/er+arzt kind/er+bett kind/er+lied kind/er+geburtstag kind/er+freund
  kind/er+märchen kind/er+schuh wind+licht wind+spiel wind+hund tasche/n+uhr uhr+zeiger werk+bank werk+tag
  stadt+mauer stadt+tor stadt+park stadt+bus stadt+bahn stadt+teil hafen+stadt welt+karte schlaf+zimmer
  essen.v/-en+zimmer zimmer+decke zimmer+wand zimmer+mann woche/n+markt jahr+markt bauer/n+markt markt+stand
  blume/n+garten gemüse+garten rose/n+garten garten+arbeit garten+bank garten+teich garten+erde post+auto
  müll+auto auto+fahrer auto+fahrt auto+schlüssel auto+dach auto+fenster auto+rad auto+bus bus+fahrt
  bus+haltestelle rad+fahrt post+amt post+karte post+kasten fahren/-en+karte geburtstag/s+karte straße/n+karte
  karte/n+haus schutz+brille haus+arbeit schule/-e+arbeit arbeit/s+tisch schnee+sturm schnee+decke schnee+regen
  schnee+anzug nuss+baum banane/n+baum baum+blüte baum+kuchen baum+frosch puppe/n+bett bett+tuch bett+kante
  nacht+lampe nacht+topf regen+wald regen+hose regen+wetter wiese/n+blume glocke/n+blume papier+blume
  blume/n+strauß blume/n+laden blume/n+erde blume/n+schale blume/n+kiste blume/n+korb
  tomate/n+saft waschen/-en+schüssel banane/n+saft bauch+schmerz würfel+becher tanne/n+zapfen hals+weh
  hemd+knopf gold+topf kuh+stall kaffee+pause kerze/n+halter kissen+schlacht kaffee+kanne kerze/n+ständer
  kirsche/-e+kern
  spiel+straße wasser+burg tee+wasser tee+licht geburtstag/s+tisch tennis+spiel tisch+tennis fenster+platz
  fenster+bild puppe/n+stuhl puppe/n+zimmer kaffee+tisch wasser+ballon mittag/s+zeit mittag/s+sonne sand+eimer
  wasser+eimer sand+kiste sport+auto wasser+schlacht papier+schiff dach+stuhl haus+tor puppe/n+tisch
  essen.n/s+zeit ein+rad kind/er+rad eingang/s+tür garten+möbel schule/-e+aufgabe wasser+becher brot+brett
  ei/er+uhr geist/er+bahn geist/er+haus glocke/n+spiel holz+stuhl holz+bett schnee+hose garten+hütte
  schnee+hütte baum+hütte wasser+kanne licht/er+kette blume/n+kette bett+lampe tisch+löffel
  buch+regal schlaf+platz schloss+garten wasser+schüssel schule/-e+tafel tomate/n+brot ein+topf kopf+weh
  zirkus+tier
  fuß+ball+platz haus+tür+klingel haus+tür+schlüssel feuer+wehr+auto feuer+wehr+mann kind/er+zimmer+tür
  tür+klingel+knopf zahn+creme+tube regen+bogen+farbe sonne/n+blume/n+kern spiel+zeug+kiste schule/-e+bus+fahrer
  auto+bahn+brücke flug+hafen+bus bahn+hof+uhr geburtstag/s+kuchen+kerze kopf+kissen+bezug bett+decke/n+bezug
  hand+tuch+halter regen+schirm+ständer berg+bahn+fahrt schnee+ball+schlacht apfel+baum+blüte fuß+ball+spiel
  hand+ball+spiel tisch+tennis+ball
t3
  leuchten/-en+turm kirche/-e+turm wasser+turm glocke/n+turm burg+turm rollen/-en+stuhl berg+steiger
  erde/-e+beben erde/-e+beere flug+platz flug+gast bahn+steig buch+handlung blitz+ableiter brief+marke
  brief+freund brief+papier bus+fahrer computer+spiel dach+boden dach+fenster daumen+nagel fenster+bank
  fenster+brett fenster+glas fisch+teich fisch+stäbchen fleisch+wolf frosch+könig garten+zaun garten+tor
  garten+haus gemüse+suppe geschenk+papier gold+schatz gras+halm hals+kette haus+meister himmel+bett hoch+haus
  rat+haus gast+haus krank/en+haus puppe/n+haus kaffee+tasse kartoffel+salat kind/er+wagen klavier+stunde
  kleid/er+schrank knopf+loch kopf+hörer kürbis+suppe land+karte schatz+karte luft+ballon luft+matratze
  mittag+essen.n müll+eimer nacht+hemd nuss+schale obst+garten räuber+bande ritter+burg salat+schüssel sand+sturm
  schlaf+anzug see+stern spiegel+bild stein+bruch stern+bild tafel+kreide unter+hose vogel+käfig wasser+flasche
  zahn+rad zeit+schrift zirkus+zelt zucker+dose tier+park tier+arzt tor+wart lampe/n+schirm löwe/n+zahn
  pause/n+brot sonne/n+aufgang flasche/n+post schreiben/-en+tisch waschen/-en+maschine fahren/-en+rad
  geburtstag/s+geschenk arbeit/s+platz liebe/s+lied bild/er+rahmen hund/e+leine tennis+ball korb+ball faust+ball
  malen/-en+kasten gäste+zimmer
  ab+gang ab+lauf ab+druck ab+schnitt ab+schlag ab+satz ab+stand ab+teil ab+fluss ab+bruch ab+sicht ab+wasser
  ab+bild ab+wehr ab+lage ab+ordnung ab+grund ab+schrift ab+frage an+fang an+schlag an+stand an+satz an+lauf
  an+ordnung an+sprache an+blick an+sturm an+fahrt an+flug an+schrift aus+druck aus+lauf aus+schlag aus+sicht
  aus+stellung aus+schnitt aus+weg aus+land aus+blick aus+bruch aus+zeit aus+lage durch+blick durch+lauf
  durch+schlag durch+sicht ein+druck ein+blick ein+lauf ein+schlag ein+schnitt ein+satz ein+stand ein+sicht
  ein+bruch ein+lage ein+stellung mit+arbeit mit+bürger mit+sprache mit+fahrer nach+frage nach+druck
  nach+schlag nach+satz nach+schrift nach+sicht nach+spiel nach+beben nach+weis über+druck über+schlag
  über+schrift über+sicht über+weg über+fahrt über+flug über+lauf über+gewicht über+stunde über+fluss um+kreis
  um+bruch um+schlag um+lauf um+satz um+sicht um+stellung um+lage unter+grund unter+gang unter+stand
  unter+schrift unter+teil unter+satz unter+lage unter+boden unter+holz vor+sicht vor+schrift vor+satz
  vor+stand vor+lauf vor+fahrt vor+druck vor+zimmer vor+raum vor+platz vor+tag vor+arbeit vor+rat vor+spiel
  vor+wand vor+land vor+stadt vor+dach vor+leben vor+lage vor+zeit vor+jahr vor+woche vor+freude zu+satz
  zu+stand zu+lauf zu+fluss zu+fahrt zu+schlag zu+schrift zu+stellung zu+ordnung zu+lage zu+hörer zu+schnitt
  hin+weg hin+fahrt hin+flug hin+spiel hin+sicht hin+blick hinter+teil hinter+zimmer hinter+land hinter+mann
  vorder+teil vorder+mann gegen+stand gegen+schlag gegen+druck gegen+licht gegen+mittel gegen+tor gegen+gewicht
  hoch+druck hoch+land hoch+rad hoch+blüte hoch+brücke fern+fahrt fern+weh fern+sicht fern+bahn fern+straße
  fern+fahrer gleich+stand gleich+stellung selbst+schutz selbst+liebe haupt+schule haupt+post haupt+eingang
  haupt+gang haupt+schalter grund+stein grund+wasser grund+gesetz grund+farbe grund+recht grund+steuer
  grund+mauer haus+ordnung haus+recht haus+rat haus+wirtschaft haus+post haus+mittel haus+pferd haus+mann
  buch+druck buch+halter platz+regen platz+karte platz+wart kirche/-e+platz fall+obst wasser+kraft wasser+werk
  wasser+sport bahn+schalter schule/-e+ordnung schule/-e+meister schule/-e+schiff licht+blick licht+bild
  licht+jahr licht+schein licht+maschine licht+hof licht+bogen stern+licht blitz+licht nacht+licht
  zeit+schalter stein+schlag tisch+ordnung erde/-e+boden wald+boden hose/n+boden zucker+brot brot+kasten
  brot+zeit brot+suppe tier+schutz tier+leben tier+kreis tier+handlung tier+wärter tier+liebe kind/er+schutz
  kind/er+arbeit kind/er+stunde kind/s+kopf straße/n+kind sturm+wind fahrt+wind see+wind berg+wind wind+kraft
  wind+schutz wind+park wind+fang wind+hose stand+uhr blume/n+uhr uhr+werk uhr+kette uhr+glas gas+werk
  eisen+werk fahren/-en+werk schuh+werk spiel+werk schlag+werk werk+raum zelt+stadt garten+stadt geist/er+stadt
  welt+stadt stadt+haus stadt+rat stadt+leben stadt+wald stadt+bild stadt+kirche stadt+schloss märchen+welt
  vogel+welt spiel+welt geist/er+welt welt+meister welt+uhr spiel+raum schlaf+raum arbeit/s+raum pause/n+raum
  schutz+raum gast+raum fuß+raum tag/es+raum raum+station raum+anzug raum+fahrer raum+flug raum+fahrzeug
  krank/en+zimmer zimmer+schlüssel zimmer+tanne obst+markt gemüse+markt fisch+markt blume/n+markt pferd/e+markt
  auto+markt baum+markt tier+markt markt+korb haus+garten dach+garten tee+garten garten+blume garten+bahn
  garten+mauer geist/er+schiff post+schiff kirche/n+schiff see+schiff fluss+schiff schlacht+schiff schiff+bruch
  schiff/s+arzt schiff/s+koch schiff/s+glocke auto+marke auto+gas auto+karte auto+hof auto+haus nacht+bus
  post+bus nacht+flug vogel+flug ballon+flug mond+flug flug+schein flug+karte flug+tag flug+wetter flug+hund
  flug+fisch flug+stunde flug+schule ab+fahrt see+fahrt geist/er+fahrt himmel+fahrt nacht+fahrt taube/n+post
  bahn+post flug+post schiff/s+post post+wagen stern+karte wetter+karte zeit+karte jahr/es+karte woche/n+karte
  karte/n+tisch pferd/e+kraft schlag+kraft arbeit/s+kraft lehre/-e+kraft kraft+fahrer kraft+wagen kraft+raum
  kraft+futter kraft+sport farbe/-e+druck wasser+druck reifen+druck druck+knopf druck+schrift druck+maschine
  druck+papier druck+platte druck+farbe druck+kopf regen+schutz feuer+schutz kopf+schutz hand+schutz
  wasser+schutz blitz+schutz wald+schutz vogel+schutz schutz+mann schutz+hütte schutz+anzug schutz+mauer
  schutz+dach schutz+hund nacht+arbeit holz+arbeit arbeit/s+anzug arbeit/s+schuh arbeit/s+hose arbeit/s+weg
  arbeit/s+woche arbeit/s+tier arbeit/s+pferd arbeit/s+amt arbeit/s+stunde nacht+leben schule/-e+leben
  hund/e+leben leben/s+jahr leben/s+baum liebe/s+apfel herz+kirsche herz+könig herz+arzt herz+blut herz+schmerz
  herz+weh blut+hund blut+tropfen schnee+schuh schnee+kette schnee+wasser schnee+brille mond+nacht
  mond+fahrzeug mond+aufgang mond+fisch straße/n+baum baum+wolle baum+schule baum+schnitt fluss+bett
  krank/en+bett bett+zeug bett+bezug bett+kasten liebe/s+nacht nacht+schrank nacht+tier nacht+vogel
  nacht+himmel nacht+stunde land+regen eis+regen gold+regen regen+dach schlüssel+blume eis+blume blume/n+kind
  blume/n+ständer blume/n+sprache schnitt+blume
  haar+creme milch+laden kaffee+tafel malen/-en+tafel sturm+lampe flasche/n+bürste kanne/n+deckel
  reifen+wechsel nagel+bürste käfig+ei bauer/n+hemd tee+laden wolle/-e+mantel hütte/n+käse kleid/er+ständer
  tasche/n+spiegel kern+aufgabe ballon+reifen möbel+laden wetter+ballon essen.v/-en+stäbchen pause/n+klingel
  bürger+meister gipfel+station kartoffel+messer kleid/er+puppe taube/n+futter wurm+loch gold+rahmen
  mantel+knopf wagen+burg koch+platte becher+halter atom+müll steig+eisen wolle/-e+tuch katze/n+haar
  zucker+melone zucker+löffel strauß/en+ei benzin+kanne bücher+freund beere/n+obst fang+leine fleisch+farbe
  klavier+deckel bein+freiheit ente/n+ei suppe/n+fleisch abschied/s+geschenk eisen+zaun kreide+farbe atom+kern
  käse+brett löwe/n+käfig ente/n+stall zeitung/s+ständer tee+ei flasche/n+hals becher+deckel gemüse+messer
  gemüse+saft computer+maus bücher+brett brille/n+bär bücher+schrank räuber+nest apfel+blüte kaffee+topf
  zeitung/s+ente kirsche/-e+blüte katze/n+gras wiese/n+gras gast+geschenk teich+frosch eimer+deckel
  fleisch+tomate banane/n+kiste brücke/n+wärter gras+blüte finger+glied tomate/n+schlacht nuss+kern
  kirsche/-e+tomate kürbis+kern zaun+könig beere/n+saft matratze/n+bezug fleisch+käse finger+schale
  märchen+könig könig/s+burg kissen+bezug geburtstag/s+strauß katze/n+halter krank/en+station teich+rose
  malen/-en+kreide abschied/s+lied salat+löffel zirkus+löwe flocke/n+futter wolle/-e+gras
  post+mann tasche/n+buch markt+tasche post+tasche haupt+mann eis+zeit haus+müll bogen+gang bücher+markt
  bücher+tisch bücher+bus zahn+stein vorder+zahn nacht+creme tag/es+creme fuß+creme sport+tag ball+sport
  schnee+sport luft+sport flug+sport kind/er+sport park+haus park+uhr zelt+bahn spiel+zelt zeug+haus stein+zeug
  fahren/-en+stuhl fahren/-en+zeit fahren/-en+weg fahrer+tür fahrer+haus hahn/en+fuß haupt+hahn fall+apfel
  stein+obst garten+messer brief+korb spiel+bein hoch+burg licht+kasten wehr+turm
  wehr+gang nagel+bett raum+hafen berg+werk berg+fuß berg+fahrt schrank+bett unter+schrank tee+zeit tee+haus
  tee+tisch hund/e+schule hund/e+bett geburtstag/s+spiel ende/-e+spiel tag/es+ende welt+ende kopf+ende
  wasser+suppe schale/n+tier wasser+schale jahr+gang teich+wasser feuer+vogel wand+karte stein+wand ein+wand
  feuer+wand schalter+raum fuß+schalter nacht+schalter schlüssel+kind farbe/n+spiel farbe/-e+karte schutz+farbe
  kern+zeit kern+stadt kern+kraft luft+brücke tier+halter tür+halter karte/n+ständer luft+schlacht
  schlacht+haus schlacht+tier blüte+zeit leuchten/-en+feuer leuchten/-en+schiff gast+zimmer gast+spiel
  gast+garten tisch+gast fuß+steig bus+steig flug+steig post+marke spiel+marke haus+marke welt+marke
  post+papier dach+zimmer turm+dach zimmer+fenster bank+haus stein+fisch sonne/n+fisch schutz+zaun schnee+zaun
  tor+raum tor+weg hinter+tor geschenk+karte geschenk+tisch liebe/s+geschenk blume/n+geschenk buch+geschenk
  puppe/n+spiel kaffee+haus kaffee+zeit kaffee+fahrt kaffee+garten kaffee+wasser garten+salat haus+salat
  wagen+tür ballon+fahrt ballon+blume mittag/s+tisch flasche/n+kind flasche/n+boden haus+wart möbel+haus
  kind/er+möbel schule/-e+möbel krieg/s+spiel lauf+bahn lauf+spiel kopf+freiheit fuß+freiheit haupt+teil
  welt+teil kopf+teil fuß+teil haupt+satz satz+ball an+lage spiel+ordnung land+wirtschaft wirtschaft/s+weg
  sprache/-e+schule sprache/-e+spiel sprache/-e+buch garten+anlage kreis+spiel gipfel+buch kind/er+station
  abschied/s+spiel schule/-e+alter schule/-e+amt regen+anzug haus+anzug flug+anzug
  haupt+aufgabe turm+aufgang banane/n+brot schiff/s+bauch bauer/n+garten bauer/n+kind spiel+bericht bürger+haus
  computer+tisch computer+raum ei/er+kopf eisen+tür fuß+eisen flocke/n+blume gegen+frage spiel+freude
  blume/n+freund garten+freund haus+freund buch+freund wasser+frosch futter+haus futter+platz futter+zeit
  gas+licht geburt/s+haus geburt/s+stadt geist/er+hand wasser+geist baum+geist tisch+gesellschaft
  hand+glocke gras+land gras+platz gäste+bett gäste+haus tier+haar arbeit/s+hemd holz+boden
  holz+turm holz+schiff holz+tier holz+kopf holz+markt hörer+post spiel+hütte kartoffel+feuer katze/n+tisch
  katze/n+bett schiff/s+katze kette/n+brief fuß+kette kirche/n+tür kirche/n+raum kirche/n+uhr markt+kirche
  kirsche/-e+wasser klavier+schule klavier+stuhl klavier+spiel sonne/n+kleid blume/n+kleid kleid/er+markt
  koch+zeit koch+feuer kind/er+konto schule/-e+kreide kreide+bild herz+krank kuh+blume käse+fuß könig/s+kind
  könig/s+haus könig/s+stadt sonne/n+könig schnee+königin ball+königin nacht+königin laden+tür laden+tisch
  spiel+laden lampe/n+licht kopf+lampe hand+lampe garten+lampe lehre/-e+buch lehre/-e+raum malen/-en+schule
  malen/-en+tisch schutz+mantel maschine/n+raum maschine/n+haus flug+maschine wind+maschine land+maschine
  spiel+matte auto+matte mittel+weg mittel+schule mittel+fuß märchen+spiel haus+märchen natur+stein natur+kind
  pause/n+spiel arbeit/s+pause pferd/e+fuß pferd/e+bahn stein+platte boden+platte bett+rahmen rat+schlag
  regal+boden ritter+schlag ritter+spiel rollen/-en+tisch wind+rose sand+rose baum+saft schloss+platz
  schnee+schloss liebe/s+schmerz schreiben/-en+arbeit schreiben/-en+zimmer ein+schreiben schule/-e+schrift
  see+boden see+karte see+weg see+gang über+see hoch+see zu+seher sicht+schutz tisch+spiegel wasser+spiegel
  tier+stall stand+bild stand+licht stand+platz stand+fuß spiel+stand blume/n+stand sonne/n+stand
  stunde/n+schlag spiel+stunde regen+sturm feuer+sturm sonne/n+sturm brot+stäbchen stein+tafel taube/n+schlag
  taube/n+haus stadt+taube wasser+topf tropfen/-en+stein tisch+vase boden+vase schule/-e+wechsel aus+weis
  wetter+schutz grund+wissen schule/-e+wissen buch+wissen wolf/s+kind wolle/-e+markt brot+würfel zirkus+kind
  zirkus+platz zirkus+schule zucker+wasser
  leuchten/-en+turm+wärter brief+kasten+schlüssel brief+marke/n+album garten+zaun+tür kind/er+wagen+rad
  mittag+essen.n+zeit müll+eimer+deckel tier+arzt+praxis tier+park+eingang bahn+steig+kante
  straße/n+bahn+haltestelle puppe/n+haus+möbel feuer+zeug+benzin wand+uhr+zeiger sport+platz+wart
  luft+ballon+fahrt kaffee+tasse+henkel fenster+bank+kissen zahn+arzt+praxis
t4
  welt+raum welt+krieg leben/s+lauf leben/s+mittel leben/s+freude meinung/s+freiheit regierung/s+chef
  umwelt+schutz natur+schutz wetter+bericht wirtschaft/s+krise gesellschaft/s+ordnung arbeit/s+markt
  arbeit/s+vertrag arbeit/s+zeit wissen/s+durst ein+fluss über+blick über+gang vor+bild vor+teil nach+teil
  gegen+teil gegen+satz gleich+gewicht mit+glied mit+leid selbst+vertrauen grund+lage grund+satz haupt+stadt
  kraft+werk kraft+fahrzeug wind+rad daten+schutz daten+bank bank+konto kredit+karte steuer+erklärung
  gesetz+buch fern+seher hoch+schule hoch+wasser nieder+schlag nieder+lage herz+schlag blut+druck zeit+geist
  zeit+alter durch+bruch durch+schnitt durch+messer um+weg um+stand um+fang an+teil an+sicht vor+schlag
  vor+stellung hin+weis hinter+grund vorder+grund licht+geschwindigkeit schall+mauer schall+platte
  sprache/-e+lehre sprache/-e+wissenschaft gesundheit/s+amt freiheit/s+statue ausbildung/s+platz
  versicherung/s+vertrag gewohnheit/s+tier schönheit/s+königin tag/es+ordnung tag/es+zeitung jahr/es+ende
  jahr/es+wechsel staat/s+bürger staat/s+anwalt geburt/s+tag liebe/s+kummer liebe/s+erklärung recht/s+anwalt
  recht/s+staat ansicht/s+karte abschied/s+brief krieg/s+schiff krieg/s+ende friede/ns+taube wille/ns+kraft
  glaube/ns+frage aus+gang ein+gang vor+gang durch+gang um+gang zu+gang über+fall vor+fall aus+fall durch+fall
  raum+schiff raum+fahrt
  bewusst+sein gesellschaft/s+spiel unter+ordnung aus+gleich boden+schatz boden+schutz boden+satz boden+station
  wind+geschwindigkeit wind+bruch mauer+werk hütte/n+werk leben/s+werk haupt+werk bild+werk druck+werk
  lehre/-e+werk werk+meister werk+vertrag werk+schutz berg+stadt kreis+stadt stadt+gas stadt+staat unter+welt
  nach+welt vor+welt arbeit/s+welt leben/s+welt welt+wirtschaft welt+sprache welt+zeit welt+ordnung welt+geist
  welt+schmerz welt+bürger welt+markt leben/s+raum sprache/-e+raum raum+luft raum+ordnung markt+lage
  markt+wirtschaft markt+bericht markt+ordnung auto+versicherung flug+gesellschaft flug+sand leben/s+kraft
  atom+kraft geist/es+kraft wirtschaft/s+kraft gegen+kraft feuer+kraft kraft+maschine gas+druck nieder+druck
  unter+druck zeitung/s+druck arbeit/s+schutz staat/s+schutz recht/s+schutz leben/s+schutz gesundheit/s+schutz
  versicherung/s+schutz schutz+geist staat/s+recht gast+recht vor+recht gewohnheit/s+recht arbeit/s+recht
  stadt+recht bürger+recht leben/s+recht recht/s+lage recht/s+kraft recht/s+weg recht/s+ordnung recht/s+frage
  recht/s+wissenschaft recht/s+bruch recht/s+stellung recht/s+lehre recht/s+mittel zeit+arbeit arbeit/s+leben
  arbeit/s+kreis arbeit/s+jahr arbeit/s+ordnung arbeit/s+gang liebe/s+leben nach+leben über+leben
  gesellschaft/s+leben wirtschaft/s+leben geist/es+leben leben/s+ende leben/s+versicherung leben/s+wille
  leben/s+frage leben/s+lage leben/s+bahn leben/s+bild freiheit/s+liebe gegen+liebe liebe/s+spiel liebe/s+nest
  blut+bahn blut+zucker blut+bild blut+stein blut+bank mond+jahr mond+bahn woche/n+bett
  schönheit/s+schlaf rahmen+handlung gesundheit/s+krise anwalt/s+praxis regierung/s+krise gipfel+treffen
  gesellschaft/s+kleid steuer+gesetz gewicht/s+limit krise/n+treffen geschwindigkeit/s+limit amt/s+kette
  platte/n+vertrag waschen/-en+benzin lehre/-e+freiheit versicherung/s+amt kredit+rahmen kredit+limit
  friede/ns+vertrag gesundheit/s+bericht steuer+marke mittel+gewicht friede/ns+gipfel meinung/s+wechsel
  abschied/s+schmerz natur+schönheit eisen+hütte flasche/n+kürbis gesundheit/s+bewusst hafen+anlage
  glaube/ns+krieg umwelt+gipfel kredit+krise natur+schatz krieg/s+bericht umwelt+steuer umwelt+bewusst
  fahrzeug+halter bande/n+chef umwelt+gesetz lied/er+schatz himmel/s+zelt regierung/s+bericht natur+gesetz
  friede/ns+wille regierung/s+wechsel schall+geschwindigkeit regierung/s+erklärung wille/ns+erklärung
  natur+wissenschaft atom+anlage praxis+bezug selbst+bewusst
  platz+halter fahrzeug+brief brücke/n+kopf schiff/s+brücke wasser+blüte leuchten/-en+tisch
  leuchten/-en+kraft zeit+fenster bank+karte bank+recht welt+bank gast+land marke/n+schutz marke/n+recht
  bild+marke luft+fahrzeug wasser+fahrzeug arbeit/s+essen.n druck+schalter druck+bogen an+bruch kraft+rad
  praxis+raum praxis+tag eingang/s+post möbel+markt an+zeiger krieg/s+zeit krieg/s+recht krieg/s+kind
  luft+krieg land+krieg lauf+werk freiheit/s+recht freiheit/s+baum regierung/s+zeit welt+regierung umwelt+recht
  wirtschaft/s+recht wirtschaft/s+raum wirtschaft/s+schule wasser+wirtschaft krise/n+zeit krise/n+fall
  herz+krise leben/s+krise welt+krise ordnung/s+liebe ein+ordnung vertrag/s+recht grund+vertrag haupt+vertrag
  zeit+vertrag vor+vertrag teil+zeit aus+satz recht/s+satz vorder+satz welt+lage kopf+lage lage+karte
  kredit+brief auto+kredit steuer+recht steuer+karte steuer+kraft gesetz/es+kraft gesetz/es+werk schutz+gesetz
  fall+gesetz schall+schutz schall+druck über+schall bild+sprache staat/s+bahn atom+uhr bahn+anlage
  licht+anlage kreis+tag kreis+bahn nach+frist welt+gipfel zeit+limit leben/s+alter amt/s+zimmer amt/s+zeit
  amt/s+weg amt/s+haus haupt+amt vorder+ansicht stadt+ansicht leben/s+aufgabe blut/s+bande bauch+raum
  mond+beben vor+bericht bild+bericht stadt+bürger wind+ei eisen+zeit faust+recht aus+fluss durch+fluss
  zeit+frage grund+frage haupt+frage an+frage um+frage tag/es+frage arbeit/s+freude friede/ns+zeit
  welt+friede ab+gas geburt/s+land geburt/s+recht geist/es+arbeit flug+geschwindigkeit
  fall+geschwindigkeit gesellschaft/s+raum gesellschaft/s+recht bahn+gesellschaft gewicht/s+kraft unter+gewicht
  kind/er+glaube glocke/n+stuhl holz+schutz wasser+hose kirche/n+recht kirche/n+tag haupt+kirche welt+kirche
  zeit+konto post+konto unter+konto haupt+konto gegen+konto kreide+zeit könig/s+weg könig/s+wasser gegen+könig
  lehre/-e+stuhl lehre/-e+gang loch+karte maschine/n+arbeit mauer+fall gegen+meinung meister+brief
  mittel+schiff natur+recht natur+raum kraft+natur licht+pause zeit+pfeil zeit+rahmen schule/-e+rat land+rat
  hoch+regal zeit+räuber an+schnitt schreiben/-en+kraft schrift+bild um+schrift flug+schrift see+recht
  stand+recht aus+stand an+stellung unter+stellung nach+stellung grund+stellung markt+stellung stunde/n+buch
  weg+stunde bild/er+sturm taube/n+turm versicherung/s+karte versicherung/s+fall versicherung/s+recht
  feuer+versicherung tier+versicherung unter+versicherung über+versicherung nach+versicherung
  vertrauen/s+schutz brief+wechsel wechsel+spiel wiese/n+grund vor+wissen welt+wissen stein+wolle flug+zirkus
  ausbildung/s+zeit ausbildung/s+gang grund+ausbildung schule/-e+ausbildung
  selbst+bewusst+sein wasser+kraft+werk atom+kraft+werk wind+kraft+anlage blut+kreis+lauf umwelt+schutz+gesetz
  daten+schutz+gesetz steuer+erklärung+frist wirtschaft/s+krise+gipfel regierung/s+chef+treffen
  arbeit/s+markt+lage kredit+karte+limit hoch+wasser+schutz haupt+stadt+flughafen welt+raum+station
`;
