# frozen_string_literal: true

module Api
  module V1
    class StanzasController < ApplicationController
      before_action :set_document
      before_action :set_stanza, only: %i[update destroy duplicate]

      def create
        stanza = @document.stanzas.build(stanza_params)
        if stanza.save
          render json: { stanza: StanzaBlueprint.render_as_hash(stanza) }, status: :created
        else
          render json: { errors: stanza.errors.full_messages }, status: :unprocessable_content
        end
      end

      def update
        if @stanza.update(stanza_params)
          render json: { stanza: StanzaBlueprint.render_as_hash(@stanza) }
        else
          render json: { errors: @stanza.errors.full_messages }, status: :unprocessable_content
        end
      end

      def destroy
        @stanza.destroy
        render json: { message: 'Stanza deleted' }
      end

      def reorder
        ids = params[:ids]
        unless ids.is_a?(Array)
          return render json: { error: 'ids must be an array' }, status: :unprocessable_content
        end

        expected = @document.stanzas.pluck(:id).to_set
        unless ids.length == expected.size && ids.to_set(&:to_i) == expected
          return render json: { error: 'ids must contain exactly the document stanza IDs' },
                        status: :unprocessable_content
        end

        stanza_map = @document.stanzas.index_by(&:id)
        ActiveRecord::Base.transaction do
          ids.each_with_index do |id, index|
            stanza_map[id.to_i].update!(position: index + 1)
          end
        end
        render json: { message: 'Reordered' }
      end

      def duplicate
        new_stanza = ActiveRecord::Base.transaction do
          s = @stanza.dup
          s.position = @document.stanzas.maximum(:position).to_i + 1
          s.save!
          copy_lines(@stanza, s)
          s
        end
        render json: { stanza: StanzaBlueprint.render_as_hash(new_stanza) }, status: :created
      rescue ActiveRecord::RecordInvalid => e
        render json: { errors: e.record.errors.full_messages }, status: :unprocessable_content
      end

      private

      def set_document
        @document = current_user.documents.find(params[:document_id])
      rescue ActiveRecord::RecordNotFound
        render json: { error: 'Not found' }, status: :not_found
      end

      def set_stanza
        @stanza = @document.stanzas.find(params[:id])
      rescue ActiveRecord::RecordNotFound
        render json: { error: 'Not found' }, status: :not_found
      end

      def stanza_params
        params.permit(:title, :position)
      end

      def copy_lines(source, target)
        source.lines.order(:position).each do |line|
          target.lines.create!(content: line.content, position: line.position)
        end
      end
    end
  end
end
