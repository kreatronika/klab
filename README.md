# K-LAB

Image transformations, patterns, typography, 3D, distortions, experiments. Whatever comes to my mind.

Most of these tools exist because I needed them. Some are one-offs, some keep growing. Take what you like, change it, make something of your own.

**Try them live, nothing to install:** [Halftone](https://kreatronika.com/klab/halftone/) · [Patterns](https://kreatronika.com/klab/patterns/) · [all of K-LAB](https://kreatronika.com/klab)

## Tools

Halftone and Patterns started with a motorcycle suit I was designing: I needed a quick way to prototype the graphics for it. They turned out to be so much fun that I took them a bit further.

![Front and back of a motorcycle suit with wavy halftone lines and a repeated motif](images/suit.png)

### Halftone

[![Halftone](images/halftone.png)](https://kreatronika.com/klab/halftone/)

Turns a gradient into a vector halftone: dots, squares, diamonds, hexagons or lines. Drop in an SVG logo and it blends into the raster, or clears a space in it. Exports SVG and PNG, and an exported file can be loaded back with all its settings.

**[▶ Live demo: Halftone](https://kreatronika.com/klab/halftone/)**

### Patterns

[![Patterns](images/patterns.png)](https://kreatronika.com/klab/patterns/)

Makes a seamless pattern from one SVG motif, set on a grid or scattered. Shuffle the size, rotation and position until it looks right, then export one tile as SVG or PNG.

**[▶ Live demo: Patterns](https://kreatronika.com/klab/patterns/)**

## Who makes this, and how

I'm [Tomasz Bijaczyk](https://kreatronika.com/#about), a self-taught product designer from Szczecin, Poland, with a degree in software engineering. I never took the programming path: apart from a few things I needed and built myself, I don't code for a living or day to day. I do know how software gets made.

Everything here is vibe coded. I try to maintain good practices and clean code, but I judge the tools by using them.

Vibe coding set my creativity free, and this is where I experiment with it. Use these tools, take them apart, make them your own. If something breaks, let me know.

## Run it yourself

You need [Node.js](https://nodejs.org) 22.12 or newer.

```sh
npm install
npm run halftone    # http://localhost:5188
npm run patterns    # http://localhost:5189
```

`npm test` runs the tests, `npm run build` builds both tools into their `dist` folders.

## License

The code is under the [MIT license](LICENSE). The Kreatronika name and logo, the suit design and the logos on it are not part of it.

Made by [Kreatronika](https://kreatronika.com) · [Contact](https://kreatronika.com/#contact) · [LinkedIn](https://www.linkedin.com/in/tomaszbijaczyk/)
