import type { Raw } from "./compounds";

/**
 * Deutsche Zusammensetzungen, von Hand geschrieben. Stufe 2 = 6-9 Jahre, 3 = 10-15, 4 = ab 16.
 * `a+b` ergibt "ab". Fugenelemente stehen hinter dem Wort: `arbeit/s+zimmer` = Arbeitszimmer, `sonne/n+blume` = Sonnenblume.
 * Fällt am Wortende ein Buchstabe weg, steht `schule/-e+hof` (Schulhof). Die Karten zeigen immer die reinen Wörter ("Arbeit", "Zimmer").
 * Alle Teile kleingeschrieben, ß bleibt ß (die Karten werden in Großbuchstaben dargestellt, dort wird daraus SS).
 */
export const de: Raw = {
  2: {
    pairs: `
      haus+tür haus+tier haus+schuh haus+aufgabe fuß+ball hand+ball schnee+ball wasser+ball fuß+weg hand+schuh hand+tuch
      hand+tasche tisch+tuch kopf+tuch schnee+mann sand+mann eis+mann müll+mann milch+mann schnee+flocke regen+bogen
      pfeil+bogen regen+mantel regen+wurm bücher+wurm holz+wurm regen+tropfen regen+schirm zahn+bürste haar+bürste
      zahn+arzt zahn+creme hand+creme sonne/n+creme buch+laden bild/er+buch lied/er+buch koch+buch märchen+buch
      tag/e+buch bett+decke tisch+decke wolle/-e+decke tür+klingel tür+schloss tür+matte spiel+platz sport+platz
      park+platz zelt+platz markt+platz spiel+zeug feuer+zeug flug+zeug werk+zeug fahren/-en+zeug auto+bahn eisen+bahn
      straße/n+bahn auto+reifen wasser+hahn gas+hahn wasser+fall ab+fall ein+fall zu+fall wasser+melone milch+glas
      milch+kuh eis+bär eis+würfel eis+zapfen eis+creme apfel+baum apfel+saft apfel+kuchen sand+kuchen käse+kuchen
      kirsche/-e+baum birne/-e+baum tanne/n+baum obst+baum brot+messer brot+korb tisch+bein stuhl+bein schule/-e+hof
      bauer/n+hof schule/-e+bus schule/-e+buch schule/-e+tasche schule/-e+weg sand+burg sand+kasten brief+kasten
      blume/n+kasten feuer+wehr kopf+kissen kopf+schmerz finger+nagel bauch+weh flug+hafen bahn+hof mond+licht
      kerze/n+licht sonne/n+schein mond+schein kerze/n+schein stern+schnuppe schiff+fahrt wald+weg berg+bahn
      schuh+schrank tee+kanne tee+löffel ei/er+becher kind/er+zimmer kind/er+garten bücher+regal sonne/n+blume
      sonne/n+brille sonne/n+schirm hund/e+hütte katze/n+futter blume/n+vase blume/n+topf blume/n+wiese
      geburtstag/s+kuchen geburtstag/s+kind arbeit/s+zimmer liebe/s+brief tag/es+licht woche/n+ende maus/e+falle
      rose/n+strauß tomate/n+suppe banane/n+schale jahr/es+zeit pferd/e+stall ente/n+teich vogel+nest vogel+haus
      uhr+turm turm+uhr wand+uhr sand+uhr sonne/n+uhr licht+schalter post+schalter
    `,
    triples: `
      fuß+ball+platz haus+tür+klingel haus+tür+schlüssel feuer+wehr+auto feuer+wehr+mann kind/er+zimmer+tür
      tür+klingel+knopf zahn+creme+tube regen+bogen+farbe sonne/n+blume/n+kern spiel+zeug+kiste
      schule/-e+bus+fahrer auto+bahn+brücke flug+hafen+bus bahn+hof+uhr geburtstag/s+kuchen+kerze kopf+kissen+bezug
      bett+decke/n+bezug hand+tuch+halter regen+schirm+ständer berg+bahn+fahrt schnee+ball+schlacht apfel+baum+blüte
      fuß+ball+spiel hand+ball+spiel tisch+tennis+ball
    `,
  },
  3: {
    pairs: `
      leuchten/-en+turm kirche/-e+turm wasser+turm glocke/n+turm burg+turm rollen/-en+stuhl berg+steiger erde/-e+beben
      erde/-e+beere flug+platz flug+gast bahn+steig buch+handlung blitz+ableiter brief+marke brief+freund brief+papier
      bus+fahrer computer+spiel dach+boden dach+fenster daumen+nagel fenster+bank fenster+brett fenster+glas
      fisch+teich fisch+stäbchen fleisch+wolf frosch+könig garten+zaun garten+tor garten+haus gemüse+suppe
      geschenk+papier gold+schatz gras+halm hals+kette haus+meister himmel+bett hoch+haus rat+haus gast+haus
      kranke/n+haus puppe/n+haus kaffee+tasse kartoffel+salat kind/er+wagen klavier+stunde kleid/er+schrank
      knopf+loch kopf+hörer kürbis+suppe land+karte schatz+karte luft+ballon luft+matratze mittag+essen müll+eimer
      nacht+hemd nuss+schale obst+garten räuber+bande ritter+burg salat+schüssel sand+sturm schlaf+anzug see+stern
      spiegel+bild stein+bruch stern+bild tafel+kreide unter+hose vogel+käfig wasser+flasche zahn+rad zeit+schrift
      zirkus+zelt zucker+dose tier+park tier+arzt tor+wart lampe/n+schirm löwe/n+zahn pause/n+brot sonne/n+aufgang
      flasche/n+post schreiben/-en+tisch waschen/-en+maschine fahren/-en+rad geburtstag/s+geschenk arbeit/s+platz
      liebe/s+lied bild/er+rahmen hund/e+leine tennis+ball korb+ball faust+ball malen/-en+kasten gäste+zimmer
    `,
    triples: `
      leuchten/-en+turm+wärter brief+kasten+schlüssel brief+marke/n+album garten+zaun+tür kind/er+wagen+rad
      mittag+essen+zeit müll+eimer+deckel tier+arzt+praxis tier+park+eingang bahn+steig+kante straße/n+bahn+haltestelle
      puppe/n+haus+möbel feuer+zeug+benzin wand+uhr+zeiger sport+platz+wart luft+ballon+fahrt kaffee+tasse+henkel
      fenster+bank+kissen zahn+arzt+praxis
    `,
  },
  4: {
    pairs: `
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
      glaube/ns+frage aus+gang ein+gang vor+gang durch+gang um+gang zu+gang über+fall vor+fall aus+fall durch+fall raum+schiff raum+fahrt
    `,
    triples: `
      selbst+bewusst+sein wasser+kraft+werk atom+kraft+werk wind+kraft+anlage blut+kreis+lauf umwelt+schutz+gesetz
      daten+schutz+gesetz steuer+erklärung+frist wirtschaft/s+krise+gipfel regierung/s+chef+treffen
      arbeit/s+markt+lage kredit+karte+limit hoch+wasser+schutz haupt+stadt+flughafen
      welt+raum+station
    `,
  },
};
