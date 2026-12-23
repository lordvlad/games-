/** Compounds: tier header t2..t4, then `a+b`, `a/s+b` (linking s), `a/-e+b` (drops -e), `a+b+c`. */
export const combos = `
t2
  sun+flower sun+shine sun+set sun+light sun+glasses moon+light star+light day+light snow+man snow+ball
  snow+flake rain+bow rain+coat rain+drop foot+ball basket+ball base+ball hand+ball hand+bag tooth+brush
  hair+brush paint+brush nail+brush tooth+paste book+case bed+room bath+room class+room play+room play+ground
  back+pack air+plane sea+plane sail+boat row+boat life+boat fire+man post+man milk+man mail+man milk+shake
  pan+cake cup+cake cheese+cake pop+corn butter+fly.n fire+fly.n dragon+fly.n star+fish gold+fish jelly+fish
  cat+fish cow+boy cow+bell door+bell blue+bell bird+house dog+house tree+house hen+house door+mat home+work
  house+work key+board moon+beam ear+ring finger+nail thumb+nail bed+time bath+time lunch+time play+time
  news+paper sand+paper wall+paper water+melon honey+bee bath+tub hot+dog ice+cream pea+nut egg+shell sea+shell
  nut+shell sea+horse wind+mill scare+crow sand+castle sand+box lunch+box mail+box tool+box tea+pot tea+spoon
  flower+pot swim+suit ant+hill black+board horse+shoe lady+bug bed+bug
  sun+beam sun+hat house+boat back+yard book+bag pine+cone blue+berry black+berry blue+bird black+bird
  lady+bird tea+cup tea+bag butter+cup bird+seed fire+ball bee+hive play+mate fish+bowl pop+gun
  hat+box egg+cup school+boy school+bag sand+pit hair+cut tea+time day+time night+time air+bag
  eye+lid eye+ball foot+bridge door+step hand+shake hand+stand
  door+bell+button sun+flower+seed rain+coat+pocket snow+man+hat foot+ball+team basket+ball+net base+ball+cap
  tooth+paste+tube gold+fish+bowl bed+room+door bath+room+door class+room+door play+ground+slide hand+bag+strap
  air+plane+wing sail+boat+race snow+ball+fight ice+cream+cone water+melon+seed tree+house+ladder honey+bee+hive
  lunch+box+lid mail+box+key tea+pot+lid pop+corn+bowl milk+shake+straw cup+cake+tin
t3
  light+house thunder+storm snow+storm sand+storm water+fall rain+fall snow+fall wheel+chair arm+chair
  high+chair sea+weed sea+shore earth+quake earth+worm air+port air+line air+mail book+shelf book+store
  book+worm cook+book note+book text+book birth+day blue+print body+guard life+guard blood+hound board+walk
  bath+robe card+board car+pool check+mate class+mate room+mate team+mate clock+wise count+down cross+word
  cup+board day+break day+dream dish+washer door+way down+stairs up+stairs draw+bridge drive+way dust+bin
  eye+brow eye+sight farm+house fire+place fire+works finger+print foot+print foot+step grand+father
  grand+mother grass+hopper gun+powder hail+stone head+ache tooth+ache stomach+ache head+line heart+beat
  high+way hill+top tree+top horse+back hour+glass ice+berg key+hole knee+cap lip+stick mouse+trap over+coat
  pass+port pick+pocket pillow+case pine+apple quick+sand rail+way river+bank sauce+pan school+yard short+cut
  sky+scraper snow+board space+ship spot+light stop+watch straw+berry sun+burn sun+rise suit+case sweat+shirt
  table+cloth table+spoon time+table toe+nail under+line water+proof week+end whirl+pool wind+shield wish+bone
  work+shop wrist+watch year+book flash+light head+light candle+light moon+shine
  snow+shoe snow+drop sea+bird sea+bed hot+house goal+keeper bell+boy paper+boy tool+shed rain+storm
  wind+storm moon+walk dog+fish hair+net cow+shed mail+bag star+ship pea+hen sand+bag sand+man
  sun+bed honey+moon honey+pot night+cap night+shirt door+man horse+man sea+man ice+box air+ship
  foot+hill hand+print hand+rail hand+out sea+water gun+boat out+door in+door out+law out+line
  out+back out+break out+house over+board over+night over+time over+load over+turn over+view over+work
  over+pass over+sleep over+cook over+hand under+ground under+arm under+pass under+coat under+sea under+world
  under+stand under+way under+water under+shirt up+hill up+load up+stream up+wind up+set up+right
  in+land in+come in+mate with+in off+shore off+line on+line down+hill down+load down+fall
  down+stream down+wind down+right stand+by walk+through for+ever ever+more never+more more+over who+ever
  what+ever where+ever how+ever after+noon after+life high+light high+land high+brow top+coat top+sail
  table+top work+top house+top book+end end+note end+point light+ship fire+light sky+light back+light
  tea+light guide+book copy+book check+book pocket+book work+book paper+back book+mark book+shop play+book
  bank+book work+man work+out work+bench work+day work+week work+horse work+room work+mate work+house
  team+work paper+work foot+work stone+work ground+work paint+work hand+work back+door back+fire back+hand
  back+water back+board back+drop back+ache back+up cut+back pay+back come+back fall+back play+back
  roll+back sun+block sun+cream sun+spot sun+fish house+fly.n house+keeper house+mate house+coat play+house
  school+house boat+house bath+house store+house guard+house gate+house wheel+house road+house glass+house fire+house
  tea+house snow+suit snow+bank man+hole ice+man boat+man chair+man dust+man foot+man gun+man
  line+man news+man space+man watch+man wing+man law+man sea+grass sea+port board+room star+board
  head+board foot+board mother+board wall+board base+board cheese+board sail+board fall+out wind+fall land+fall
  hair+line life+line neck+line shore+line time+line bee+line hot+line land+line base+line line+up
  fire+arm fire+proof fire+storm cross+fire gun+fire brush+fire water+mill water+mark water+way water+line
  water+bed water+wheel water+hole rain+water dish+water bath+water ground+water head+lock head+room head+stone
  head+stand head+wind head+way hot+head bone+head block+head air+head foot+note eye+glasses air+brush
  air+lock air+time air+way air+drop air+play air+gun day+bed day+pack pay+day week+day
  time+keeper time+frame time+out life+time down+time up+time star+dust moon+flower moon+stone moon+rise
  hail+storm corn+flower ball+room net+ball paint+ball land+mark land+lady main+land farm+land grass+land
  dream+land heart+land mother+land father+land gate+way arch+way road+way walk+way key+stone sand+stone
  birth+stone cap+stone mill+stone store+room store+keeper shop+keeper tea+shop sweat+shop ship+yard ship+mate
  mother+ship candle+stick yard+stick step+father step+mother step+ladder stream+bed wall+flower worm+hole ring+worm
  ear+worm farm+yard stock+yard boat+yard key+ring road+work road+bed rail+road rail+car guard+rail
  school+room school+work class+work pot+hole stock+pot dust+pan pan+handle bed+pan dish+pan ice+pack
  ice+pick ice+cap arm+pit birth+place place+mat check+point ball+point gun+point port+hole car+port
  space+port post+card post+mark post+box post+bag bed+post gate+post guide+post pay+load pay+off
  pay+out pay+wall pass+word pass+key pick+up tooth+pick lock+pick photo+copy pea+coat play+off
  play+suit play+school play+list horse+play word+play sail+plane turn+coat turn+table turn+over turn+out
  turn+key stop+light stop+over door+stop back+stop short+stop ear+ache heart+ache apple+sauce sauce+boat
  arm+hole wind+bag bank+note sand+bank cloud+bank bath+mat bird+bath blood+bath foot+bath cross+beam
  up+beat down+beat off+beat back+beat bed+spread bed+roll bed+cover flower+bed hot+bed seed+bed
  bee+keeper bell+flower birth+mark birth+right black+mail black+out black+list black+head blood+shed blood+line
  blood+stone blue+grass blue+bottle blue+fish boat+load body+work body+suit body+board bone+yard fish+bone
  brain+wave break+down break+out break+up wind+break fire+break butter+milk butter+nut butter+cream button+hole
  cake+walk fish+cake short+cake tea+cake hot+cake honey+cake car+load box+car race+car flash+card
  key+card time+card cat+walk cat+suit copy+cat cheese+cloth dish+cloth sail+cloth tea+cloth dust+cloth
  cross+bow cross+wind cross+over cross+walk under+cut cut+out cut+off dog+fight watch+dog gun+dog
  door+frame door+post dream+boat dream+world over+draw over+drive bird+feed news+feed feed+bag fence+post
  cat+fight gun+fight finger+board lady+finger shell+fish sail+fish butter+fish flash+gun news+flash fly.n+paper
  fly.n+over fly.n+trap horse+fly.n sand+fly.n gate+keeper sand+glass grand+stand hair+style hair+ball home+less
  home+room horse+power horse+hair horse+box race+horse pack+horse hot+spot news+hound key+note key+word
  law+less length+wise cross+wise mark+down mark+up mouse+hole mouse+mat fish+net news+print news+room
  news+boy news+stand note+paper ground+nut paper+mill rain+proof set+up shoe+box shoe+shine short+hand
  short+list short+wave sleep+over sleep+suit space+walk space+suit tea+room thumb+print thunder+bird toe+cap
  watch+tower wish+list week+night word+list work+space back+space mail+room lunch+room coat+room egg+head
  river+bed river+boat cook+out check+out check+up lock+out lock+up look+out walk+out stand+out
  sun+down over+come night+life
  on+set on+shore on+board through+out
  light+house+keeper thunder+storm+cloud wheel+chair+ramp air+port+gate pass+port+photo key+hole+cover
  hair+brush+handle head+line+news foot+print+pattern finger+print+powder wind+mill+blade door+way+arch
  school+yard+fence pillow+case+cover week+end+trip sun+burn+cream wrist+watch+strap life+guard+tower
  life+boat+crew after+noon+tea space+ship+door sea+shore+walk
t4
  break+through blind+fold blood+stream bottle+neck brain+storm by+pass check+list clock+work copy+right
  cross+roads dead+line dead+lock down+turn draw+back drop+out eye+witness feed+back fire+wall flash+back
  frame+work goal+post grass+roots guide+line hand+book head+quarters heart+break hind+sight home+land in+put
  land+slide life+style loop+hole law+suit main+stream man+power mile+stone net+work night+fall out+come
  out+look out+put over+head over+look pay+check pay+roll pit+fall proof+read road+block sea+food set+back
  short+fall sky+line sleep+walk stand+point stock+pile stop+gap trade+off under+cover under+dog view+point
  wave+length water+shed wide+spread work+force work+load work+place world+wide wrong+doing with+draw with+out
  fly.n+wheel bench+mark back+bone back+ground bird+brain
  out+post out+right out+set out+shine out+board out+standing over+land over+sight over+pay over+shoe
  under+class under+hand under+foot under+pay under+brush up+on up+turn in+set in+step off+hand
  by+line by+law by+word through+put down+play there+by there+in there+after there+with there+under
  there+on here+by here+in here+after here+with here+under where+as where+by where+in what+not
  after+birth high+ball basket+work mill+work life+work life+blood earth+work pass+book door+nail door+keeper
  back+slide back+bench cross+bench air+space air+frame main+frame main+sail gun+ship fire+fight fire+box
  fire+power fire+trap water+works water+power storm+water break+water head+count head+man hind+brain hind+quarters
  hind+wing brain+power case+book case+load cross+cut cross+check cross+hair dead+beat dead+head feed+stock
  flash+over heart+worm tool+room wing+nut corn+row row+lock shell+fire stream+line quick+step lock+step
  table+land head+land pit+head rail+head bridge+head ground+cover book+keeper stand+off break+neck lock+down
  block+house
  with+stand
  never+the+less none+the+less what+so+ever how+so+ever who+so+ever here+in+after there+up+on where+up+on
  in+so+far in+as+much not+with+standing for+ever+more under+ground+water back+ground+noise life+style+choice
  head+quarters+staff pay+roll+tax mile+stone+marker land+slide+risk work+load+limit brain+storm+session
  watch+tower+guard
`;
