/**
 * A few thousand of the most common English words (including frequent inflections),
 * embedded as one whitespace-separated string and split at load. No dependencies.
 * Used by own-vocabulary near-miss typo detection: a word in this set is never a typo,
 * and is always an acceptable correction target.
 */
export const COMMON_WORDS_RAW = `
the be to of and a in that have i it for not on with he as you do at this but his by from they
we say her she or an will my one all would there their what so up out if about who get which go me
when make can like time no just him know take people into year your good some could them see other
than then now look only come its over think also back after use two how our work first well way
even new want because any these give day most us is are was were been being has had having does did
done doing said says saying made makes making got gets getting went goes going gone knew known knows
took taken takes taking came comes coming saw seen sees seeing thought thinks thinking looked looks
looking wanted wants wanting gave given gives giving used uses using worked works working

about above across act action actions active activity actual actually add added adding adds address
addresses admit admitted adult affect affected after afternoon again against age agency agent agents
ago agree agreed agreement ahead air airport alarm album alive allow allowed allowing allows almost
alone along already alright although always amazing among amount amounts analysis ancient anger angle
angry animal animals announce announced annoying annual another answer answered answers anxious anybody
anymore anyone anything anyway anywhere apart apartment apologize apparently appeal appear appeared
appears apple application applications applied apply applying appreciate approach appropriate approve
approved april area areas argue argued argument arm arms army around arrange arrive arrived art article
articles artist aside ask asked asking asks asleep aspect assume assumed assuming attack attempt
attempted attempts attend attention attitude audience august author authority automatic automatically
available average avoid awake award aware away awesome awful awkward

baby background backup backwards bad badly bag balance ball band bank bar base based basic basically
basis bath battery battle beach bear beat beautiful beauty became become becomes becoming bed bedroom
beer before began begin beginning begins behavior behaviour behind belief believe believed bell belong
below belt bench benefit benefits beside besides best bet better between beyond bicycle big bigger
biggest bill billion bind bird birth birthday bit bite bits black blame blank block blocked blocking
blocks blog blood blow blue board boat body book books boot border bored boring born borrow boss both
bother bottle bottom bought bounce bound box boxes boy brain brand brave bread break breakfast breaking
breaks breath breathe brick bridge brief bright brilliant bring bringing brings broad broke broken
brother brothers brought brown browser buddy budget bug buggy bugs build building builds built bunch
burn burned business busy butter button buttons buy buying

cake calculate calendar call called calling calls calm camera camp campaign cancel cancelled candidate
cannot capable capacity capital captain car card cards care career careful carefully cares carry
carrying case cases cash cat catch category caught cause caused causes causing cell center central
century certain certainly chain chair challenge chance chances change changed changes changing channel
chapter character characters charge chart chat cheap check checked checking checks cheese chicken
chief child children choice choices choose chooses choosing chose chosen church circle city claim
claims class classes classic clean cleaned cleaner cleaning clear cleared clearly clever click clicked
clicking client clients climb clock close closed closely closer closes closing cloud clouds club clue
coach code coded codes coding coffee cold collect collection college color colors column columns
combine combined come comfortable command commands comment commented comments commercial common
communicate communication community company compare compared comparison compile compiled compiler
compiling complain complete completed completely complex complicated component components computer
computers concept concern concerned condition conditions conference confidence confirm confirmed
conflict conflicts confused confusing connect connected connection consider considered considering
consistent constant constantly contact contain contained contains content contents context continue
continued continues contract control controls conversation convert converted cook cool copied copies
copy copying core corner correct corrected correctly cost costs couch count counted counter counting
counts country couple course court cover covered crash crashed crashes crashing crazy cream create
created creates creating creative credit crime crisis critical cross crowd cry cultural culture cup
current currently custom customer customers cut cute cuts cutting

dad daily damage dance danger dangerous dark data database date dates daughter days dead deal dealing
dear death debate decade december decent decide decided decision decisions deep deeper default defaults
defense define defined definitely definition degree delay delete deleted deletes deleting deliver
delivered delivery demand depend dependency dependent depends depth describe described description
design designed designer desk despite destroy detail detailed details detect detected determine
develop developed developer developers developing development device devices dialog die died
difference differences different differently difficult dig digital dinner direct direction directly
directory dirty disable disabled disagree disappear discover discuss discussed discussion disease
dish display distance divide doctor document documentation documents dog dollar dollars domain
door double doubt down download downloaded dozen draft drag draw drawing dream dress drink drive
driver drivers driving drop dropped drops drove drug dry due dumb during duty

each eager ear earlier early earn earth easier easily east easy eat eating economic economy edge
edit edited editing editor edits education effect effective effects effort efforts eight either
elect election electric element elements else elsewhere email emails embarrassing emergency emotional
employee employees empty enable enabled enables end ended ending ends enemy energy engine engineer
engineering engineers enjoy enough ensure enter entered entire entirely entries entry environment
equal equally error errors escape especially establish estimate even evening event events eventually
ever every everybody everyday everyone everything everywhere evidence evil exact exactly exam example
examples excellent except exception exceptions exchange excited exciting exercise exist existed
existing exists expand expect expected expecting expensive experience experiment expert explain
explained explanation explicit explicitly export exported express extend extension extensions extra
extract extremely eye eyes

face fact factor factors fail failed failing fails failure fair fairly faith fall false familiar
family famous fan fancy far farm fast faster fat father fault favor favorite fear feature features
february fee feed feedback feel feeling feelings feels fell fellow felt female few field fields
fight fighting figure figured file files fill filled filter filters final finally finance financial
find finding finds fine finger finish finished fire firm fish fit five fix fixed fixes fixing flag
flags flat flight floor flow fly focus folder folders follow followed following follows food foot
football force forced foreign forest forever forget forgot forgotten fork form format formats
formatted former forms forth fortune forward found four frame free freedom freeze french frequent
fresh friday friend friendly friends from front fruit frustrated frustrating full fully fun function
functions fund funny further future

gain game games gap garage garden gas gate gather gave general generally generate generated generating
generation gentle gently genuine german gift girl give glad glass global goal goals god gold golf
gonna google got gotten government grab grade grand grant graph grass great greater greatest green
grew ground group groups grow growing growth guard guess guessing guest guide guilty guitar gun guy
guys

habit hair half hall hand handle handled handler handles handling hands hang happen happened happening
happens happy hard harder hardly hardware hate head header headers health healthy hear heard hearing
heart heat heavy height held hell hello help helped helpful helping helps hence here hero hidden hide
high higher highest highlight highly hill himself hire history hit hits hold holding holds hole holiday
home honest honestly hope hopefully horrible horse hospital host hot hotel hour hours house housing
however huge human humans humor hundred hungry hurry hurt husband

ice idea ideal ideas identify identity ignore ignored ignoring ill illegal image images imagine
immediately impact implement implementation implemented import important importantly imported
impossible improve improved improvement include included includes including income incorrect increase
increased indeed independent index indicate individual industry info inform information initial
input inputs inside insist install installed installing instance instances instead institution
insurance intended interest interested interesting interface internal international internet
interview into introduce invalid invest investment invite involve involved iron island issue issues
item items itself

jacket january job jobs join joined joke journey judge july jump june junior jury just justice

keep keeping keeps kept key keyboard keys kick kid kids kill killed kind kinda kinds king kitchen knee
knife knock

lab label labels lack lady laid lake land language languages laptop large largely larger largest last
late lately later latest laugh launch law lawyer lay layer layout lazy lead leader leading leads learn
learned learning least leave leaves leaving led left leg legal less lesson let lets letter letters
level levels library license lie life lift light likely limit limited limits line lines link linked
links list listen listening lists literally little live lived lives living load loaded loading loads
loan local locally locate located location lock locked log logged logging logic login logs long
longer look loop loops loose lose losing loss lost lot lots loud love loved lovely low lower luck
lucky lunch

machine machines mad magic mail main mainly maintain major majority male man manage managed management
manager manual manually many map maps march mark marked market marriage married mass master match
matched matches matching material materials math matter matters max maximum maybe meal mean meaning
means meant measure meat media medical medium meet meeting meetings member members memory men mental
mention mentioned menu merge merged merges merging mess message messages messed messy met method
methods middle might mile military milk million mind mine minimum minor minute minutes mirror miss
missed missing mission mistake mistakes mix mixed mobile mode model models modern modify module
modules mom moment monday money monitor month months mood moon moral more morning mostly mother motion
mount mountain mouse mouth move moved movement moves movie moving much multiple music must myself
mystery

name named names narrow nation national native natural naturally nature near nearly neat necessary
neck need needed needing needs negative neighbor neither nervous network never nevertheless news next
nice night nine nobody node nodes noise none nor normal normally north nose note noted notes nothing
notice noticed november number numbers nurse

object objects obvious obviously occasion occur occurred october odd off offer offered office officer
official often oil okay old older once online open opened opening opens operate operation operations
opinion opportunity opposite option optional options orange order ordered orders ordinary organization
original originally others otherwise ought ourselves outcome output outputs outside overall own owner

pace pack package packages page pages paid pain paint pair panel panic paper parent parents park part
particular particularly parties partly partner parts party pass passed passes passing password
passwords past paste pasted patch path paths patient pattern patterns pause pay paying peace pen
people per percent perfect perfectly perform performance perhaps period permission permissions person
personal personally phase phone photo photos phrase physical pick picked picture pictures piece pieces
pile pin pink pipe place placed places plain plan planned planning plans plant platform play played
player playing please pleased plenty plus pocket point pointed pointer pointing points police policy
polite political politics pool poor pop popular port portion position positive possible possibly post
posted potential pound power powerful practice prefer preferred prepare prepared presence present
press pressure pretty prevent previous previously price pride primary print printed printing prior
priority private probably problem problems process processes processing produce product production
products professional profile program programming programs progress project projects promise proof
proper properly property proposal propose protect proud prove provide provided provider provides
public publish published pull pulled pulling purple purpose push pushed pushing put puts putting

quality quarter queen query question questions queue quick quickly quiet quite quote

race radio rain raise raised ran random randomly range rank rare rarely rate rather raw reach reached
react read reader reading reads ready real reality realize realized really reason reasonable reasons
recall receive received recent recently recognize recommend record records recover red reduce
reduced refer reference references reflect refresh refuse regard regarding region register regular
reject related relationship release released releases relevant reload rely remain remember remind
remote remove removed removes removing rename renamed render rendered rendering rent repair repeat
repeated replace replaced reply report reported reports represent request requested requests require
required requirement requirements requires research resource resources respect respond response
responses responsible rest restart restarted restore result results retry return returned returning
returns reveal review reviewed reviewing reviews rich rid ride right ring rise risk river road rock
role roll room root rough round route row rows rule rules run running runs rush

sad safe safety said sale salt same sample sand saturday save saved saving scale scared scene schedule
school science score screen screw script scripts scroll sea search searching season seat second
seconds secret section sections security seem seemed seems select selected selection self sell send
sending sends senior sense sensitive sent sentence separate separately september series serious
seriously serve server servers service services session sessions set sets setting settings settle
setup seven several severe sex shake shall shape share shared sharing sharp sheet shell shift shine
ship shirt shoe shoot shop short shortly shot should shoulder shout show showed showing shown shows
shut sick side sign signal signed significant silly similar simple simply since sing single sister
sit site sites sitting situation six size sizes skill skills skin skip skipped sky sleep slide slight
slightly slow slower slowly small smaller smart smell smile smoke smooth snow social society soft
software sold solid solution solutions solve solved somebody somehow someone something sometimes
somewhat somewhere son song soon sorry sort sorted sorting sound sounds source sources south space
spaces speak speaker speaking special specific specifically speech speed spell spelling spend spent
spirit split spot spread spring square stable staff stage stand standard standards star stars start
started starting starts state statement states station status stay stayed steal step steps stick
still stock stomach stone stop stopped stopping stops storage store stored stories storm story
straight strange stranger strategy stream street strength stress strict string strings strong
strongly structure struggle stuck student students studio study stuff stupid style subject submit
success successful successfully such sudden suddenly suffer sugar suggest suggested suggestion suit
summary summer sun sunday super supply support supported supports suppose supposed sure surely
surface surprise surprised survey survive switch switched symbol system systems

table tag tags tail take talk talked talking tall tank target task tasks taste tax tea teach teacher
team teams tear tech technical technique technology telephone tell telling tells temperature template
templates temporary ten tend term terminal terms terrible test tested testing tests text than thank
thanks theirs theme themselves theory therefore thick thin thing things third thirty those though
thousand thread threads three threw through throughout throw thursday thus ticket tie tight till
time timer times tiny tip tired title today together told tomorrow tone tonight too took tool tools
tooth top topic total totally touch tough tour toward towards town track trade traffic train training
transfer translate transition trash travel treat tree trial trick tried tries trigger trip trouble
truck true truly trust truth try trying tuesday turn turned turning turns twelve twenty twice type
typed types typical typically typing

ugly ultimately unable uncle under understand understanding understood unfortunately unique unit units
university unknown unless unlike unlikely until unusual update updated updates updating upgrade upon
upper upset upstairs urban urgent usage useful useless user users usual usually

valid validate value values variable variables variety various vehicle version versions very via
video view views village violence visible vision visit visual voice volume vote

wait waiting wake walk walked walking wall want war warm warn warning warnings wash waste watch watched
watching water wave weak wealth weapon wear weather web website wedding wednesday week weekend weekly
weeks weird welcome west wet whatever wheel whenever where whereas wherever whether while white whole
whom whose why wide wife wild willing win wind window windows wine wing winner winter wire wise wish
within without woman women won wonder wonderful wood word words wore world worried worry worse worst
worth wow write writer writes writing written wrong wrote

yard yeah yellow yes yesterday yet young yours yourself youth zero zone

ability able absolute absolutely accept accepted access accident according account accurate achieve
acknowledge acquire adapt addition additional adjust administration admin advance advanced advantage
adventure advice afford afraid aggressive agenda aim alert alias aligned alignment alternative
alternatively ambitious analyze anniversary annotation anticipate anxiety apology appendix approval
arbitrary architecture arrangement array arrays artificial ascending assert assertion assign assigned
assignment assist assistant associate association assumption atmosphere attach attached attachment
attribute attributes audio authentication authorization autumn backend balance bandwidth banner
bare barely batch beginner benchmark beta binary blind blob bold bonus boolean boost bottleneck
boundary bracket brackets breakdown breeze brightness broadcast bucket buffer bulk bullet bundle
calculation calculator canvas caption capture careless carousel cascade casual catalog cautious
celebrate certificate chaos chapter charset cheat checklist checksum chunk chunks cipher clarify
clause clipboard clone cloned closure cluster collapse collision combination comma comparable
compatibility compatible competition complaint complexity compliance comply compose composition
compress compression compute concat concatenate concurrency concurrent conditional configuration
congratulations connector consecutive consensus consequence conservative consistency console
constraint constraints construct constructor consume consumer container containers contribute
contribution contributor convention conversion cookie coordinate correction correspond corrupt
corrupted counterpart coverage credential credentials criteria crop cursor cycle

dashboard deadline debt decimal declaration declare decode decorator dedicated deduct deep
definitive delegate delimiter demo deny deploy derive descending descriptor destination destruct
detach developer diagram dictionary digit dimension disabled disaster disconnect discord dispatch
distinct distribute distribution dock documentation draft duplicate duplicates duration dynamic
dynamically

effectively efficient elegant embed embedded emit encode encoding encounter encrypt encryption
endless enforce engagement enhance enormous enterprise entity equivalent essential evaluate
evaluation exceed exclude excluded execute executed execution exhaust expiration expire expired
explore exponential expose expression external

fallback familiar fatal favourite fetching filename finite firewall firmware flash flexible
float floating folder footer foreground format formula fragment framework frequency friction
function functional fundamental

gateway generic gesture gigabyte glitch granular graphic graphics grid guarantee guideline handshake
hardcoded hash heading heap helper helpers hierarchy highlight hint histogram horizontal hover

icon icons identical identifier ignore illustrate immutable impact implicit improvement incident
incoming increment indent indentation infinite inherit inheritance initialize inject injection
inner insert inserted inspect inspector instant instruction instructions integer integrate
integration integrity intent interact interaction interactive intermediate interpret interval
intuitive inventory invoke irrelevant isolate isolated iterate iteration

kernel keyword keywords latency launcher layered leak legacy length lengths lifetime limitation
linear listener literal loader locale logo lookup lowercase

macro maintenance malicious mandatory mapping margin markup mask matrix measurement mechanism
merchant mesh microphone migrate migration milestone minimal minimize mismatch modal modular
monitoring multiply mutable mutation

native navigate navigation negotiate nested nesting notation notification notifications null
numeric

offset opacity operator optimal optimize optimization oracle orchestrate orientation origin
outdated outer overflow overhead overlap overlay override overwrite overwritten

padding pane parallel parameter parameters parent parse partial partition patience payload
peer pending percentage permanent persist persistent pipeline pixel pixels placeholder playground
pointer polish poll popup portal portfolio predict prediction prefix premium preserve preview
primitive principle privacy procedure processor production profit prompt prompts property
protocol prototype provision proxy publisher purge

quota quotes ratio readable reasoning rebuild receipt recipe recipient recursive redirect
redundant refactor refine registry regression reliable remainder reminder render rendering
replica repository representation reproduce reset resize resolution resolve resolved retain
retrieve reuse revenue reverse revert reverted revision rewrite robust rotate router routine
runtime

sandbox scan scenario scheduler scheme scope screenshot seamless segment semantic sequence serial
serialize session setter shadow shortcut sidebar signature silent simplify simulate simulation
skeleton slack slice snapshot socket sophisticated spam spec specification specify spinner
spreadsheet stack staging statistics sticky storage strategy stretch subscribe subscription
substitute subtle suffix suite summarize superior suspend sustainable symbol synchronize syntax
synthetic

tab tablet terminate terminology textbox theme threshold throttle thumbnail timeline timezone
toggle token tokens tolerance tracker tradeoff transaction transform transparent traverse tree
trim trivial troubleshoot truncate tutorial tweak typo typos

undefined underline undo unexpected unexpectedly uniform unify unlimited unlock unnecessary
unsupported update upload uploaded uppercase utility

validation vendor verbose verify vertical viewer virtual visibility visitor vulnerable

warehouse widget width wildcard wizard workaround workflow wrapper

yield zoom

ah aha alright btw cuz hmm huh idk imo lol nah nope ok oops ooh ugh uh um whoa wtf yay yep yup
`;

export const COMMON_WORDS: Set<string> = new Set(
  COMMON_WORDS_RAW.split(/\s+/).filter(Boolean),
);
