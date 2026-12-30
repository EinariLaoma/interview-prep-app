import {readFileSync} from 'node:fs'
const read=p=>JSON.parse(readFileSync(p,'utf8'))
const labels=read('data/industries.json')
// 人工归为一级主业，保留未确认分类，不能以入选或名称推断在中国有岗。
const sectors=[
'airtable amplitude anaplan appian attentive auctane avepoint avidxchangeinc bamboohr17 bloomreach boxinc businessolverinvitationonly candidly carefeed carta caseguard celigo celonis checkr civisanalytics cloudflare colabsoftware commerceiq commvault constantcontact constellationsoftwareinc cooksys cribl cssmerge datasystemsanalystsinc debtbook devrev diligentcorporation docugami everlaw faire figma fourkites getbuilt gingerlabsinc gitlab globalizationpartners glossgenius grafanalabs greenhouse growthloop gusto higherlogic incidentiq inflectionai instabase instawork intersystems ivalua canonical bugcrowd censys cobaltio forteracorporation hiddenlayer guidepointsecurity idmeuniversityrecruiting immersive',
'alarmcom axon blacksky cadwell catapultsports clear echodynecorp geotab hellbenderinc industrialelectricmanufacturing ionq',
'10alabs ada18 alphasense ampsortation andurilindustries anthropic aperaaiinc apptronik argmax arizeai atomicmachines avride awetomaton babelstreet botauto brightai clarityinnovates cognitiv cresta deepmind diligentrobotics figureai formic gleanwork gradial haizelabs heygen humansignal instalilyai intrinsicrobotics',
'astranis bandwidth dialpad forwardnetworks',
'aperiatechnologies arcboatcompany archer56 genscript glydways hankooktireamericacorp harbingermotors',
'aircapture antora arevonenergyimpltest aypapower clearwayjobs connectder energyhub gotion generalmatter',
'advancedspace advancedtechnologyservices aevexaerospace ensco freeformfuturecorp greenworkssunriseglobalmarketing inversionspace',
'asteralabs efficientcomputer graphcore impinjexternal',
'energysolutions altaresourcetechnologiesinc',
'carbonchain',
'abacusinsights acuitymd adelphirealworld affirmedrxpbc alamarbiosciences arvinas ashfieldadvisory axsometherapeutics axuall betterhelpcom billiontoone calyxo cellsignalingtechnology79 centriaautism clinicalarchitecture coherehealth doximity eikontherapeutics ennoblecare ensemble flagshippioneeringinc garnerhealth genscript ginkgobioworks heartflowinc honehealth horizonsurgicalsystems impiricus inspiremedicalsystemsinc interwellhealth iovancebiotherapeutics ivxhealth jobsatphamily',
'3redpartners addepar1 affirm agwestfarmcredit alpaca alphaawmnaearlycareers alphataraxia aquaticcapitalmanagement arcesiumllc assetliving assuredguaranty audaxgroup axq blackedgecapital blockchain bottomlinetechnologies bracebridgecapital breezecash capitalontap cartesiansystems chicagotrading chime compeerfinancial connerstrongbuckelew cottinghambutlerinsuranceservicesinc creditunionofcolorado css drivewealth drweng dv01 dvtrading earnin edgewoodpartnersinsurancecenter elevationscreditunion elwoodtechnologies engineersgate enova exoduspoint federato figure financialtechnologypartners fiveringsllc flowtraders focusfinancialpartners galaxydigitalservices gcmgrosvenor gelbergroup generalatlantic genevatrading gofundme goremutualinsurance headlandstechnologiesllc heraldapi hivefinancialsystems horacemannservicecorporation icapitalnetwork ieqcapital instead insurify janestreet jencapinc',
'10beauty 1800contacts aloyoga arenaclub authenticbrandsgroup bevicareers birdygrey butternutbox buyersedgeplatformrecruiting chowbus constructionresources designmehair dorsia doublegood ezcaterinc fairlife fanaticscollectibles fashionnova fourhands fsastorecom fschumacherco goldenpetbrands hasbro homesolutions',
'agoda breezeairways charterup didi doordashusa duettoresearch flexport flighthub itslogisticsllc',
'bgeinc comstock convene cortland dhpace apexcompanies',
'2u americaninstitutesforresearch chanzuckerberginitiative correlationone coursera edmentum epickids incidentiq',
'2k accuweather addepar1 adswerveinc applovin athinkingape axios axs consumerreports crunchyroll detroitlions doubleverify excelsportsmanagement fccincinnati forbes gametimeunited goodwaygroup gsdm hudl impact ispottv',
'60decibelsinc 8451 9thwayinsignia abelsontaylor accenturefederalservices alku alphafmcroles altentechnologyusa amarok arcanaanalytics armada artefactlinkedin assystinc axle bluelabsanalyticsinc blueskyinnovators bluestaq bpcs capco captivation charlesriverassociates cmt criticalmass customcomputerspecialists darkwolfsolutions dbeconorthamerica ddome defenseunicorns dlhcorporation dunnhumby enigmaio eudia eulerity evolver expertnetwork foleyhoag fosphamarketing freedomconsulting gaintheory gallup grvty guidepoint harborglobal horizonindustrieslimited inizio innodatainc integra interworks jobsmckinneycom',
'',
'adcouncil bloombergdotorg grassrootsanalytics'
]
const index=new Map()
sectors.forEach((s,i)=>s.split(' ').forEach(id=>index.set(id,labels[i])))
index.set('addepar1',labels[11]);index.set('assetliving',labels[14]);index.set('incidentiq',labels[0])
export {index}
