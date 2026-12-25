#include "play.h"

#include "anim/clips.h"
#include "anim/fit.h"
#include "core/params.h"
#include "person.h"
#include "style.h"

namespace fx {

PlayFigure::PlayFigure(const std::shared_ptr<const game::GameData>& data, bool share) : Figure("Flexoid") {
  const List<const game::GameData*> builds = game::levelsOf(*data);
  const FlexoidConfig& config = builds[0]->source->config;
  sharing = share;
  style = resolveStyle(config.style);
  detail = orElse(config.detail, 1);
  leftHanded = config.leftHanded;
  missing = config.missing;
  for (const auto& [slot, choice] : config.parts) if (choice) parts[slot] = *choice;
  for (const CarryId& id : builds[0]->source->out) if (!includes(out, id)) out.push_back(id);
  for (const game::GameData* d : builds) ladder.push_back({d->source->game, d->source->face});
  for (size_t i = 1; i < builds.size(); i++) parked[int(i)] = {.data = std::shared_ptr<const game::GameData>(data, builds[i]), .meshes = {}, .baked = {}, .share = sharing};
  fit(styledBody(resolveBody(config.body, personBody(personOf(config.age, config.build, config.frame, config.features)), config.caricature), style.shape));
  game::fits(*data, stance().skeleton);
  show({.data = data, .meshes = {}, .baked = {}, .share = sharing});
  gripAid(data->aid ? Opt<Hand>(*data->aid == 'L' ? Hand::L : Hand::R) : std::nullopt);
  refreshThings(nullptr);
  for (const game::ClipData& c : data->clips) clips[c.name + (c.mirror ? "~" : "")] = game::clipOf(c);
}

void PlayFigure::build() { throw Refused("A figure of `flexoid/play` shows the builds it was given and makes none"); }

List<Str> PlayFigure::clipNames() const {
  List<Str> names;
  for (const auto& [key, clip] : clips) if (!includes(names, clip->name)) names.push_back(clip->name);
  return names;
}

ClipPtr PlayFigure::getClip(const Str& name, Opt<bool> mirror) const {
  const auto way = [&](bool m) { const ClipPtr* c = clips.find(name + (m ? "~" : "")); return c ? *c : nullptr; };
  if (mirror) return way(*mirror);
  const ClipPtr there = way(false);
  return there ? there : way(true);
}

ActionPtr PlayFigure::play(const Str& name, const PlayClipOptions& opts) {
  const ClipPtr c = getClip(name, opts.mirror);
  if (!c) throw Refused("The build has no clip \"" + name + "\"" + (opts.mirror ? " for that side" : "") + ": name it when the build is made (Flexoid.gameData)");
  return play(c, opts);
}
ActionPtr PlayFigure::play(const ClipPtr& clip, const PlayClipOptions& opts) {
  current = clip->name;
  return start(clip, opts.loop ? *opts.loop : clip->userData ? clip->userData->loop : true, opts);
}

void PlayFigure::stop() {
  current.reset();
  Figure::stop();
}

void PlayFigure::update(double dt) {
  const ActionPtr playing = action;
  const double from = playing ? playing->time : 0;
  cross(dt);
  stay(dt);
  mixer.update(dt);
  limber(dt);
  look(dt, playing.get());
  // (whoever is told of a moment may have another clip played at once)
  if (const Opt<Str> name = current; playing && name) passed(*playing, from, *name);
}

}  // namespace fx
