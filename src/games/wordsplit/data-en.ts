import type { Raw } from "./compounds";

/**
 * English compounds, hand-written. Tier 2 = ages 6-9 (everyday things), 3 = 10-15, 4 = 16+ (abstract and formal words).
 * `a+b` is the compound "ab"; three pieces make a three-part chain. Every piece is a word of its own.
 * Several compounds share a piece on purpose (sun+light, moon+light, star+light) so sheets can hold look-alike pairings.
 */
export const en: Raw = {
  2: {
    pairs: `
      sun+flower sun+shine sun+set sun+light sun+glasses moon+light star+light day+light snow+man snow+ball snow+flake
      rain+bow rain+coat rain+drop foot+ball basket+ball base+ball hand+ball hand+bag tooth+brush hair+brush paint+brush
      nail+brush tooth+paste book+case bed+room bath+room class+room play+room play+ground back+pack air+plane sea+plane
      sail+boat row+boat life+boat fire+man post+man milk+man mail+man milk+shake pan+cake cup+cake cheese+cake pop+corn
      butter+fly fire+fly dragon+fly star+fish gold+fish jelly+fish cat+fish cow+boy cow+bell door+bell blue+bell
      bird+house dog+house tree+house hen+house door+mat home+work house+work key+board moon+beam ear+ring finger+nail
      thumb+nail bed+time bath+time lunch+time play+time news+paper sand+paper wall+paper water+melon honey+bee bath+tub
      hot+dog ice+cream pea+nut egg+shell sea+shell nut+shell sea+horse wind+mill scare+crow sand+castle sand+box lunch+box
      mail+box tool+box tea+pot tea+spoon flower+pot swim+suit ant+hill black+board horse+shoe lady+bug bed+bug
    `,
    triples: `
      door+bell+button sun+flower+seed rain+coat+pocket snow+man+hat foot+ball+team basket+ball+net base+ball+cap
      tooth+paste+tube gold+fish+bowl bed+room+door bath+room+door class+room+door play+ground+slide hand+bag+strap
      air+plane+wing sail+boat+race snow+ball+fight ice+cream+cone water+melon+seed tree+house+ladder honey+bee+hive
      lunch+box+lid mail+box+key tea+pot+lid pop+corn+bowl milk+shake+straw cup+cake+tin
    `,
  },
  3: {
    pairs: `
      light+house thunder+storm snow+storm sand+storm water+fall rain+fall snow+fall wheel+chair arm+chair high+chair
      sea+weed sea+shore earth+quake earth+worm air+port air+line air+mail book+shelf book+store book+worm cook+book
      note+book text+book birth+day blue+print body+guard life+guard blood+hound board+walk bath+robe card+board car+pool
      check+mate class+mate room+mate team+mate clock+wise count+down cross+word cup+board day+break day+dream dish+washer
      door+way down+stairs up+stairs draw+bridge drive+way dust+bin eye+brow eye+sight farm+house fire+place fire+works
      finger+print foot+print foot+step grand+father grand+mother grass+hopper gun+powder hail+stone head+ache tooth+ache
      stomach+ache head+line heart+beat high+way hill+top tree+top horse+back hour+glass ice+berg key+hole knee+cap
      lip+stick mouse+trap over+coat pass+port pick+pocket pillow+case pine+apple quick+sand rail+way river+bank
      sauce+pan school+yard short+cut sky+scraper snow+board space+ship spot+light stop+watch straw+berry sun+burn
      sun+rise suit+case sweat+shirt table+cloth table+spoon time+table toe+nail under+line water+proof week+end whirl+pool
      wind+shield wish+bone work+shop wrist+watch year+book flash+light head+light candle+light moon+shine
    `,
    triples: `
      light+house+keeper thunder+storm+cloud wheel+chair+ramp air+port+gate pass+port+photo key+hole+cover
      hair+brush+handle head+line+news foot+print+pattern finger+print+powder wind+mill+blade door+way+arch
      school+yard+fence pillow+case+cover week+end+trip sun+burn+cream wrist+watch+strap life+guard+tower
      life+boat+crew after+noon+tea space+ship+door sea+shore+walk
    `,
  },
  4: {
    pairs: `
      break+through blind+fold blood+stream bottle+neck brain+storm by+pass check+list clock+work copy+right cross+roads
      dead+line dead+lock down+turn draw+back drop+out eye+witness feed+back fire+wall flash+back frame+work goal+post
      grass+roots guide+line hand+book head+quarters heart+break hind+sight home+land in+put land+slide life+style
      loop+hole law+suit main+stream man+power mile+stone net+work night+fall out+come out+look out+put over+head
      over+look pay+check pay+roll pit+fall proof+read road+block sea+food set+back short+fall sky+line sleep+walk
      stand+point stock+pile stop+gap trade+off under+cover under+dog view+point wave+length water+shed wide+spread
      work+force work+load work+place world+wide wrong+doing with+draw with+out fly+wheel bench+mark
      back+bone back+ground bird+brain
    `,
    triples: `
      never+the+less none+the+less what+so+ever how+so+ever who+so+ever here+in+after there+up+on where+up+on in+so+far
      in+as+much not+with+standing for+ever+more under+ground+water back+ground+noise life+style+choice head+quarters+staff
      pay+roll+tax mile+stone+marker land+slide+risk work+load+limit brain+storm+session watch+tower+guard
    `,
  },
};
