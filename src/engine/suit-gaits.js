// These fits are checked against every LOD0 suit, including faction variants.
// Shorter armored steps still use heel lift, knee extension and weight transfer.
const fitted={natural:true,pitchScale:.85,drop:.008,bob:.002,sway:.004,yaw:.025,roll:.012,reachMargin:.00075};
const profiles={
 worksuit:{...fitted,stride:.145,lift:.055,drop:.010,bob:.003,sway:.006,yaw:.035,roll:.018,hemMotion:{sway:.016,pitch:.010,twist:.014}},
 armor:{...fitted,stride:.120,lift:.035,hemMotion:{sway:.005,pitch:.00375,twist:.00625}},
 cloak:{...fitted,stride:.125,lift:.040,hemMotion:{sway:.020,pitch:.012,twist:.020}},
 fur:{...fitted,stride:.170,lift:.070,hemMotion:{sway:.0126,pitch:.009,twist:.0126}},
 shirt:{...fitted,stride:.180,lift:.080,hemMotion:{sway:.020,pitch:.014,twist:.020}},
 tank:{...fitted,stride:.130,lift:.045,hemMotion:{sway:.010,pitch:.008,twist:.010}},
};

export const suitGaitFits={
 'suits/deverin-jacket':'worksuit',
 'suits/duggie':'worksuit',
 'suits/fursuit':'fur',
 'suits/grounder-pounder':'armor',
 'suits/gutter-shirt':'shirt',
 'suits/kreegal-cloak':'cloak',
 'suits/pitchfork-prongshell':'armor',
 'suits/platemail':'fur',
 'suits/prongshell':'armor',
 'suits/satchel':'worksuit',
 'suits/smocker':'armor',
 'suits/vayon-worksuit':'worksuit',
 'nft-suit/dugall-freight-kreegal-cloak':'cloak',
 'nft-suit/dugall-freight-prongshell':'armor',
 'nft-suit/dugall-freight-smocker':'armor',
 'nft-suit/dugall-freight-worksuit':'worksuit',
 'nft-suit/round-power-kreegal-cloak':'cloak',
 'nft-suit/round-power-prongshell':'armor',
 'nft-suit/round-power-smocker':'armor',
 'nft-suit/round-power-worksuit':'worksuit',
 'nft-suits/aux-bioharvester':'armor',
 'nft-suits/blank-slate':'armor',
 'nft-suits/bonesaver-smock':'armor',
 'nft-suits/cargo-prongshell':'armor',
 'nft-suits/cleanshell':'armor',
 'nft-suits/festooned-fursuit':'fur',
 'nft-suits/frontier-epaulet':'fur',
 'nft-suits/gilded-prongshell':'armor',
 'nft-suits/gold-plated-prongshell':'armor',
 'nft-suits/groundskeeper':'armor',
 'nft-suits/gumsulated-techsuit':'armor',
 'nft-suits/hardshock-carapace':'armor',
 'nft-suits/hollow-gutter':'shirt',
 'nft-suits/in-memoriam':'armor',
 'nft-suits/nimble-scrapper':'worksuit',
 'nft-suits/shielded-hobbler':'armor',
 'nft-suits/slack-smocker':'armor',
 'nft-suits/stealth-pitchfork':'armor',
 'nft-suits/strapt-smocker':'armor',
 'nft-suits/swillsuit':'worksuit',
 'nft-suits/tank':'tank',
 'nft-suits/terror-commander-cape':'cloak',
 'nft-suits/terrorsuit':'armor',
 'nft-suits/the-dark-jester':'armor',
 'nft-suits/the-one-true-floatsuit':'armor',
 'nft-suits/ungrounded':'armor',
 'nft-suits/winter-fursuit':'fur',
};

export function suitGait(id,hem){
 const fit=suitGaitFits[id];
 return {...(profiles[fit]||{...fitted,stride:.09,lift:.025}),hem,fit:fit||'unreviewed'};
}

// Tank's narrow lower opening also needs fixed room around the hips. This is
// assembly fitting, shared with its markings, and never changes during a step.
export const suitHemFit=id=>id==='nft-suits/tank'?{hemEase:.75,hemWidthEase:.06,hemRoom:.025}:{hemRoom:.025};
