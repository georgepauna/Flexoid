// A scene as a glTF 2.0 file, byte for byte as three.js's GLTFExporter (r187) writes it: what this library puts into a file, and
// no more. (after three.js, MIT: native/src/three/LICENSE)
#pragma once
#include "../materials.h"
#include "mixer.h"
#include "scene.h"

namespace fx::gltf {

/** Numbers of one kind, `size` of them for each vertex: three.js's `BufferAttribute`. */
struct Attribute {
  std::variant<Floats, std::vector<uint8_t>, std::vector<uint16_t>, std::vector<int16_t>, std::vector<uint32_t>> array;
  int size = 3;
  /** Whole numbers that stand for fractions of one. */
  bool normalized = false;
  int count() const;
};

/** The arrays of a mesh as they go into the file: under the names glTF has for them (`POSITION`), in this order. */
struct Shape {
  Named<Attribute> attributes;
  Attribute index;
  /** What it can be moved into; `normal` empty where that does not turn it. */
  struct Target { Str name; Floats position, normal; };
  List<Target> targets;
  /** What it says of itself, as JSON (`extras`); empty for nothing. */
  Str said;
};
/** A geometry as it is. */
Shape shapeOf(const Geometry& g);

/** What is drawn where a mesh is. Two meshes with the same two are one in the file. */
struct Drawn {
  std::shared_ptr<const Shape> shape;
  std::shared_ptr<const Material> material;
};

struct Options {
  /** What to write for a mesh. */
  Fn<Drawn(const Mesh& mesh)> drawn;
  /** What each says of itself, as JSON (`extras`); empty for nothing. */
  Fn<Str(const Object3D& object)> node;
  Fn<Str(const Material& material)> material;
  Fn<Str(const AnimationClip& clip)> clip;
  /** Clips that move the first of the roots, or what is under it. A track of something else is left out. */
  List<std::shared_ptr<AnimationClip>> animations;
  /** The pictures that have no smaller copies of themselves for further off. */
  List<const DataTexture*> single;
  /** Pictures as text in the JSON, not in the buffer: for `text()`. */
  bool inText = false;
};

/** A file on its way: its buffer, and the JSON in pieces, so that it can still be changed. */
struct Document {
  struct View { int offset = 0, length = 0; Opt<int> target, stride; };
  /** The numbers of an accessor that are not nought: which they are, and what. */
  struct Sparse { int count = 0, at = 0, kind = 0, by = 0; };
  struct Accessor {
    Opt<int> view;
    /** The kind of number, by WebGL's names for them. */
    int kind = 0;
    int count = 0;
    Doubles max, min;
    const char* type = "";
    bool normalized = false;
    Opt<Sparse> sparse;
  };
  struct Picture { Opt<int> view; Str uri; };
  struct Node { Str said; List<int> children; Opt<int> skin; };
  std::vector<uint8_t> bytes;
  List<View> views;
  List<Accessor> accessors;
  List<Picture> images;
  List<Node> nodes;
  /** The accessors of the shapes meshes can be moved into. */
  List<int> shapes;
  /** What nothing is changed about any more, each as JSON: a list for every name; and the names of all lists in the order they were begun, which is the order they are written in. */
  Named<List<Str>> made;
  List<Str> order;
  List<int> scene;
  List<Str> extensionsUsed, extensionsRequired;

  /** The JSON, with the buffer in it as text (`data:`) or without. */
  Str json(bool withBuffer) const;
  /** The file as text: a .gltf with everything in it. */
  Str text() const { return json(true); }
  /** The file as bytes: a .glb. */
  std::vector<uint8_t> glb() const;
};

/** What is visible of these objects, each with all that is under it, and the clips. */
Document write(const List<Object3D*>& roots, const Options& options);

}  // namespace fx::gltf
