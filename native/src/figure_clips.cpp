// What of a figure goes by its clips: the face, the moments of a clip, and what a clip depends on in a body (figure.h).
#include "anim/clips.h"
#include "anim/fit.h"
#include "figure.h"
#include "userdata.h"

namespace fx {

anim::Stance Figure::stance() const { return anim::stanceOf(rig); }

void Figure::look(double dt, const AnimationAction* lead) {
  if (!live || !live->on) return;
  ActedClip acted;
  if (lead) {
    const AnimationClip& clip = *lead->getClip();
    acted = {.clip = &clip, .face = clip.userData && clip.userData->face ? &*clip.userData->face : nullptr, .duration = clip.duration};
  }
  live->act(acted, lead ? lead->time : 0, lead ? lead->loop != LoopOnce : true);
  live->update(dt);
}

void Figure::passed(const AnimationAction& action, double from, const Str& name, const Fn<bool(const anim::ClipMark&)>& of) {
  // (whoever is told may play something else: the clip stays until all are told)
  const ClipPtr clip = action.getClip();
  if (!clip->userData) return;
  for (const anim::ClipMark& mark : anim::marksPassed(clip->userData->marks, from, action.time)) if (!of || of(mark)) atMark(mark, name, *clip);
}

void Figure::atMark(const anim::ClipMark& mark, const Str& name, const AnimationClip& clip) {
  const ClipTaken* use = handling && (mark.kind == "take" || mark.kind == "stow") && clip.userData && clip.userData->carried ? &carriedBy(*clip.userData->carried, mark.bone) : nullptr;
  // only where the outfit has the place the clip was baked for: elsewhere the hand goes where such a thing usually is, and the thing is yours
  if (const Carry* place = use && use->given ? carry.find(use->point) : nullptr) {
    if (mark.kind == "stow") stow(use->hand, use->point);
    else if (!held[use->hand]) {
      // what is on the point, the outfit's own thing or one put there; from a carrier worn empty, nothing
      Object3D* thing = !place->node->children.empty() ? place->node->children[0].get() : place->filled ? this->thing(use->point) : nullptr;
      // a thing out of a pocket lies in the fingers as the clip has them, a small one (`userData.pinch`) between two of them; a handle is closed on
      if (thing) {
        const auto& in = clip.userData->hands[use->hand];
        hold(thing, use->hand, {.fingers = saidBy(thing).pinch ? Fingers::pinch : in && in->grip == "item" ? Fingers::open : Fingers::closed});
      }
    }
  }
  if (onMark) onMark(mark, name);
}

}  // namespace fx
