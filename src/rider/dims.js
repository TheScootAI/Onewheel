// Board dimensions shared by the physics (which must stay free of three.js so it can
// run headless) and the board / rider models.

export const WHEEL_R = 0.146; // tyre radius (m)
export const PAD_TOP = 0.196; // height of the foot pads above the ground
export const PAD_Z = 0.245; // centre of each foot pad fore/aft of the axle

// The rider's body as the physics sees it (physics.js "Body"; docs/features/body-collision.md): the
// mannequin's proportions (rider.js MANNEQUIN_DIMS) as rider.js poses them. The legs tip by the
// whole lean from the feet, the spine by SPINE_LEAN of it from the pelvis.
export const SPINE_LEAN = 0.45; // the spine tips this share of the lean (the rest angulates back upright: rider.js)
export const BODY_LEGS = PAD_TOP + 0.1 + 0.45 + 0.45 + 0.03; // feet to pelvis, straight legs (ankle 0.1, thigh, shin, hip joint 0.03 under the pelvis): 1.226
export const BODY_CROUCH = 1.15; // the pelvis comes down this much per unit of rider.js `crouch`
export const BODY_CHEST = 0.3; // pelvis to chest along the spine (chestLen)
export const BODY_HEAD = 0.62; // pelvis to the middle of the head along the spine (neckLen 0.51 and a little more)
