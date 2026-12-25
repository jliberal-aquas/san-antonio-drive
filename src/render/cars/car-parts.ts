import { carBody } from './body';
import { Form, SHAPES, type ShapeName } from './form';
import { Livery } from './livery';
import { carMaterial } from './material';

/** Pixels along the drawings. A slower machine gets a quarter of them. */
const DRAWING = 2048;
let share = 1;
export const setCarDetail = (reduced: boolean) => (share = reduced ? 0.25 : 1);

const drawings = new Map<ShapeName, { form: Form; livery: Livery }>();

/** Body and material of a car. The drawings are shared by all the cars of one shape. */
export function carParts(shape: ShapeName) {
  let drawing = drawings.get(shape);
  if (!drawing) {
    const form = new Form(SHAPES[shape]);
    drawing = { form, livery: new Livery(form, DRAWING * share) };
    drawings.set(shape, drawing);
  }
  const { form, livery } = drawing;
  return {
    form,
    body: carBody(form, livery, 46),
    material: carMaterial(livery),
  };
}
