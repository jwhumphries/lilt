# Time to Build!

## Order

I think we should roughly follow the ordering below:

1. Rails project init + gem setup
2. Database schema + migrations
3. Devise + OmniAuth + JWT auth
4. Documents / Stanzas / Lines CRUD
5. React app setup
6. Auth flow in React
7. Document dashboard
8. Write mode editor (the line-as-atomic-unit component)
9. Reorder mode with dnd-kit
10. Word cache + Datamuse integration
11. Analyze mode overlays

## Style

There is a style guide located in the @../style-guides repo. You should read the ruby, react, and typescript references. You don't have to read the whole guide right now, but you should make sure to add it to the @CLAUDE.md file in this repo so you know to go and read the guides before performing tasks in the specified language/frameworks. The guides are split into topics so you should be able to read individual guidelines as you need them.
There is a template for eslint, tsconfig, rubocop, etc that you should copy into this project as a starting point.

## CI

There is a CI directory in the style-guides repo. You should read it and use it to create the CI pipeline for this project.
You should write the dagger module in go.
You should use the newest alpine image for ruby.
You should use my custom frontend image from https://github.com/jwhumphries/frontend. It is an alpine image with bun and tailwind installed.
