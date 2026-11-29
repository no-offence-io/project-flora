import { deleteFaq, saveFaq } from "@/app/admin/(app)/actions";
import { ImageField } from "@/components/admin/media-field";
import { Bilingual, Button, Card, Input, Labelled } from "@/components/admin/ui";
import { getBlocksText, getText, type LocalizedBlocks, type LocalizedString } from "@/lib/admin/localized";
import SafeForm from "@/components/admin/safe-form";

export type FaqDoc = { _id: string; question?: LocalizedString; answer?: LocalizedBlocks; order?: number; image?: { _ref: string; url: string } | null };

export default function FaqForm({ item }: { item: FaqDoc | null }) {
  return (
    <SafeForm action={saveFaq} also={{ delete: deleteFaq }} className="flex max-w-[860px] flex-col gap-[42px]">
      {item && <input type="hidden" name="id" value={item._id} />}
      <Card>
        <div className="flex flex-col gap-[24px]">
          <Bilingual name="question" label="Question" en={getText(item?.question, "en")} no={getText(item?.question, "no")} required />
          <Bilingual name="answer" label="Answer" en={getBlocksText(item?.answer, "en")} no={getBlocksText(item?.answer, "no")} multiline rows={6} />
          <ImageField name="image" label="Photo (optional)" hint="Shown next to the answer when it's open." current={item?.image} frame={{ aspect: 459 / 517, fit: "cover" }} />
          <Labelled label="Position" hint="Lower numbers show first.">
            <Input name="order" type="number" defaultValue={item?.order ?? 100} className="md:max-w-[160px]" />
          </Labelled>
        </div>
      </Card>
      <div className="flex flex-col gap-[12px] md:max-w-[320px]">
        <Button>{item ? "Save" : "Add question"}</Button>
        {item && (
          <button type="submit" name="_do" value="delete" data-confirm="Delete this question? It cannot be brought back." formNoValidate className="font-gotham text-paragraph text-black/50 underline hover:text-black transition-colors">
            Delete this question
          </button>
        )}
      </div>
    </SafeForm>
  );
}
